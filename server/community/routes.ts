import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { DB } from "../db";
import { getIdentity } from "../auth/session";
import { HttpError, requireRole, requireIdentity } from "../auth/authorization";
import { readContent } from "./content";
export function communityRoutes(db: DB) {
  const r = Router();
  r.get("/me/registrations", (q, s) => {
    const u = requireIdentity(getIdentity(db, q));
    s.json(
      db
        .prepare("SELECT event_id FROM registrations WHERE user_id=?")
        .all(u.id)
        .map((row) => row.event_id),
    );
  });
  r.post("/events/:id/registration", (q, s) => {
    const u = requireIdentity(getIdentity(db, q)),
      event = readContent(db, String(q.params.id));
    if (event.kind !== "events" || event.status !== "published")
      throw new HttpError(404, "Evento não encontrado.");
    requireRole(db, u, event.churchId);
    db.prepare("INSERT OR IGNORE INTO registrations VALUES (?,?)").run(
      event.id,
      u.id,
    );
    s.json({ ok: true });
  });
  r.delete("/events/:id/registration", (q, s) => {
    const u = requireIdentity(getIdentity(db, q));
    db.prepare("DELETE FROM registrations WHERE event_id=? AND user_id=?").run(
      String(q.params.id),
      u.id,
    );
    s.json({ ok: true });
  });
  const serialize = (row: Record<string, unknown>) => ({
    id: row.id,
    churchId: row.church_id,
    userId: row.user_id,
    body: row.body,
    status: row.status,
    createdAt: row.created_at,
    author: row.display_name,
    moderatedAt: row.moderated_at,
  });
  r.get("/churches/:churchId/prayers", (q, s) => {
    const u = requireIdentity(getIdentity(db, q)),
      church = String(q.params.churchId),
      m = requireRole(db, u, church);
    const rows = db
      .prepare(
        "SELECT prayers.*,users.display_name FROM prayers JOIN users ON users.id=prayers.user_id WHERE church_id=? AND NOT (prayers.status='published' AND prayers.user_id!=? AND prayers.user_id IN (SELECT blocked_id FROM user_blocks WHERE user_id=?)) ORDER BY prayers.rowid DESC",
      )
      .all(church, u.id, u.id);
    s.json(
      rows
        .filter(
          (row) =>
            m.prayerTeam || row.user_id === u.id || row.status === "published",
        )
        .map(serialize),
    );
  });
  r.post("/churches/:churchId/prayers", (q, s) => {
    const u = requireIdentity(getIdentity(db, q)),
      church = String(q.params.churchId);
    requireRole(db, u, church);
    const v = z
      .object({
        body: z.string().trim().min(3).max(3000),
        share: z.boolean().default(false),
      })
      .parse(q.body);
    const id = randomUUID(),
      status = v.share ? "pending_publication" : "private";
    db.prepare(
      "INSERT INTO prayers (id,church_id,user_id,status,body,created_at) VALUES (?,?,?,?,?,?)",
    ).run(id, church, u.id, status, v.body, new Date().toISOString());
    s.status(201).json(
      serialize(
        db
          .prepare(
            "SELECT prayers.*,users.display_name FROM prayers JOIN users ON users.id=prayers.user_id WHERE prayers.id=?",
          )
          .get(id)!,
      ),
    );
  });
  r.patch("/prayers/:id", (q, s) => {
    const u = requireIdentity(getIdentity(db, q)),
      row = db
        .prepare("SELECT * FROM prayers WHERE id=?")
        .get(String(q.params.id));
    if (!row) throw new HttpError(404, "Pedido não encontrado.");
    const m = requireRole(db, u, String(row.church_id));
    const { status } = z
      .object({ status: z.enum(["private", "published"]) })
      .parse(q.body);
    if (status === "published") {
      if (!m.prayerTeam)
        throw new HttpError(403, "Apenas a equipe de oração pode moderar.");
      if (row.status !== "pending_publication")
        throw new HttpError(
          409,
          "O autor não solicitou publicação deste pedido.",
        );
    } else if (row.user_id !== u.id && !m.prayerTeam)
      throw new HttpError(403, "Sem permissão para alterar o pedido.");
    db.prepare(
      "UPDATE prayers SET status=?,moderator_id=?,moderated_at=? WHERE id=?",
    ).run(status, u.id, new Date().toISOString(), String(row.id));
    s.json({ ok: true });
  });
  r.delete("/prayers/:id", (q, s) => {
    const u = requireIdentity(getIdentity(db, q)),
      result = db
        .prepare("DELETE FROM prayers WHERE id=? AND user_id=?")
        .run(String(q.params.id), u.id);
    if (!result.changes) throw new HttpError(404, "Pedido não encontrado.");
    s.json({ ok: true });
  });
  return r;
}
