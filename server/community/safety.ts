import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { DB } from "../db";
import { getIdentity } from "../auth/session";
import {
  HttpError,
  requireIdentity,
  requireRole,
  getMembership,
} from "../auth/authorization";

export const REPORT_REASONS = [
  "ofensivo",
  "assedio",
  "spam",
  "privacidade",
  "outro",
] as const;

type Target = { churchId: string; authorId: string | null; title: string };

function findTarget(db: DB, kind: string, id: string): Target | null {
  if (kind === "prayer") {
    const row = db
      .prepare("SELECT church_id,user_id,status,body FROM prayers WHERE id=?")
      .get(id) as
      | { church_id: string; user_id: string; status: string; body: string }
      | undefined;
    if (!row || row.status !== "published") return null;
    return {
      churchId: row.church_id,
      authorId: row.user_id,
      title: row.body.slice(0, 120),
    };
  }
  const row = db
    .prepare("SELECT church_id,data FROM content WHERE id=?")
    .get(id) as { church_id: string; data: string } | undefined;
  if (!row) return null;
  const data = JSON.parse(row.data);
  if (data.status !== "published") return null;
  return { churchId: row.church_id, authorId: null, title: data.title };
}

/** Quem pode tratar denúncias: administração; equipe de oração para pedidos; edição para conteúdos. */
function canModerate(db: DB, userId: string, churchId: string, kind: string) {
  const m = getMembership(db, userId, churchId);
  if (!m || m.status !== "approved") return false;
  if (m.roles.includes("admin")) return true;
  return kind === "prayer" ? !!m.prayerTeam : m.roles.includes("editor");
}

/** Denúncias, bloqueio pessoal de autores e remoção de membros (conteúdo gerado por usuários). */
export function safetyRoutes(db: DB) {
  const r = Router();

  r.post("/churches/:churchId/reports", (q, s) => {
    const user = requireIdentity(getIdentity(db, q)),
      church = String(q.params.churchId);
    requireRole(db, user, church);
    const v = z
      .object({
        targetKind: z.enum(["prayer", "content"]),
        targetId: z.string().min(1).max(100),
        reason: z.enum(REPORT_REASONS),
        details: z.string().trim().max(500).default(""),
      })
      .parse(q.body);
    const target = findTarget(db, v.targetKind, v.targetId);
    if (!target || target.churchId !== church)
      throw new HttpError(404, "Conteúdo não encontrado.");
    if (target.authorId === user.id)
      throw new HttpError(400, "Você não pode denunciar o próprio conteúdo.");
    db.prepare(
      "INSERT INTO reports (id,church_id,reporter_id,target_kind,target_id,reason,details,created_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(reporter_id,target_kind,target_id) DO UPDATE SET reason=excluded.reason,details=excluded.details,status='open',created_at=excluded.created_at",
    ).run(
      randomUUID(),
      church,
      user.id,
      v.targetKind,
      v.targetId,
      v.reason,
      v.details,
      new Date().toISOString(),
    );
    s.status(201).json({ ok: true });
  });

  r.get("/churches/:churchId/reports", (q, s) => {
    const user = requireIdentity(getIdentity(db, q)),
      church = String(q.params.churchId);
    requireRole(db, user, church);
    const rows = db
      .prepare(
        "SELECT * FROM reports WHERE church_id=? AND status='open' ORDER BY created_at",
      )
      .all(church) as Record<string, string>[];
    const visible = rows.filter((row) =>
      canModerate(db, user.id, church, row.target_kind),
    );
    if (
      !visible.length &&
      !canModerate(db, user.id, church, "prayer") &&
      !canModerate(db, user.id, church, "content")
    )
      throw new HttpError(403, "Você não tem permissão para esta ação.");
    s.json(
      visible.map((row) => {
        const target = findTarget(db, row.target_kind, row.target_id);
        // A identidade de quem denunciou não é exposta à moderação.
        return {
          id: row.id,
          targetKind: row.target_kind,
          targetId: row.target_id,
          targetTitle: target?.title ?? "(já indisponível)",
          reason: row.reason,
          details: row.details,
          createdAt: row.created_at,
        };
      }),
    );
  });

  r.post("/reports/:id/resolve", (q, s) => {
    const user = requireIdentity(getIdentity(db, q));
    const report = db
      .prepare("SELECT * FROM reports WHERE id=?")
      .get(String(q.params.id)) as Record<string, string> | undefined;
    if (!report || !getMembership(db, user.id, report.church_id))
      throw new HttpError(404, "Denúncia não encontrada.");
    if (!canModerate(db, user.id, report.church_id, report.target_kind))
      throw new HttpError(403, "Você não tem permissão para esta ação.");
    const { action } = z
      .object({ action: z.enum(["hide", "dismiss"]) })
      .parse(q.body);
    const now = new Date().toISOString();
    db.exec("BEGIN IMMEDIATE");
    try {
      if (action === "hide") {
        if (report.target_kind === "prayer")
          db.prepare(
            "UPDATE prayers SET status='private',moderator_id=?,moderated_at=? WHERE id=? AND church_id=?",
          ).run(user.id, now, report.target_id, report.church_id);
        else {
          const row = db
            .prepare("SELECT data FROM content WHERE id=? AND church_id=?")
            .get(report.target_id, report.church_id) as
            { data: string } | undefined;
          if (row)
            db.prepare("UPDATE content SET data=? WHERE id=?").run(
              JSON.stringify({ ...JSON.parse(row.data), status: "draft" }),
              report.target_id,
            );
        }
      }
      // Resolve todas as denúncias abertas sobre o mesmo item.
      db.prepare(
        "UPDATE reports SET status=?,resolved_by=?,resolved_at=? WHERE church_id=? AND target_kind=? AND target_id=? AND status='open'",
      ).run(
        action === "hide" ? "hidden" : "dismissed",
        user.id,
        now,
        report.church_id,
        report.target_kind,
        report.target_id,
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    s.json({ ok: true });
  });

  r.get("/me/blocks", (q, s) => {
    const user = requireIdentity(getIdentity(db, q));
    s.json(
      db
        .prepare(
          "SELECT users.id,users.display_name FROM user_blocks JOIN users ON users.id=user_blocks.blocked_id WHERE user_id=? ORDER BY user_blocks.created_at",
        )
        .all(user.id)
        .map((row) => ({ userId: row.id, displayName: row.display_name })),
    );
  });
  r.post("/me/blocks", (q, s) => {
    const user = requireIdentity(getIdentity(db, q));
    const { userId } = z
      .object({ userId: z.string().min(1).max(100) })
      .parse(q.body);
    if (userId === user.id)
      throw new HttpError(400, "Você não pode bloquear a si mesmo.");
    // Só é possível bloquear alguém com quem se compartilha uma igreja.
    const shared = db
      .prepare(
        "SELECT 1 FROM memberships a JOIN memberships b ON a.church_id=b.church_id WHERE a.user_id=? AND b.user_id=? AND a.status='approved' LIMIT 1",
      )
      .get(user.id, userId);
    if (!shared) throw new HttpError(404, "Pessoa não encontrada.");
    db.prepare("INSERT OR IGNORE INTO user_blocks VALUES (?,?,?)").run(
      user.id,
      userId,
      new Date().toISOString(),
    );
    s.status(201).json({ ok: true });
  });
  r.delete("/me/blocks/:userId", (q, s) => {
    const user = requireIdentity(getIdentity(db, q));
    db.prepare("DELETE FROM user_blocks WHERE user_id=? AND blocked_id=?").run(
      user.id,
      String(q.params.userId),
    );
    s.json({ ok: true });
  });

  r.delete("/churches/:churchId/memberships/:userId", (q, s) => {
    const church = String(q.params.churchId),
      target = String(q.params.userId);
    requireRole(db, getIdentity(db, q), church, ["admin"]);
    const current = getMembership(db, target, church);
    if (!current) throw new HttpError(404, "Vínculo não encontrado.");
    if (current.status === "approved" && current.roles.includes("admin")) {
      const admins = db
        .prepare(
          "SELECT roles FROM memberships WHERE church_id=? AND status='approved'",
        )
        .all(church)
        .filter((row) =>
          (JSON.parse(String(row.roles)) as string[]).includes("admin"),
        );
      if (admins.length <= 1)
        throw new HttpError(
          409,
          "Mantenha pelo menos um administrador aprovado.",
        );
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        "UPDATE prayers SET status='private' WHERE user_id=? AND church_id=? AND status!='private'",
      ).run(target, church);
      db.prepare("DELETE FROM memberships WHERE user_id=? AND church_id=?").run(
        target,
        church,
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    s.json({ ok: true });
  });
  return r;
}
