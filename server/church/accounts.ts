import { Router, type Request } from "express";
import { randomInt } from "node:crypto";
import { z } from "zod";
import type { DB } from "../db";
import type { Church } from "../../src/shared/contracts";
import { getIdentity } from "../auth/session";
import {
  HttpError,
  getMembership,
  requireIdentity,
  requireRole,
} from "../auth/authorization";
import { createLimiter } from "../auth/routes";
import { LEADERSHIP, initialsFor } from "../platform";

export type ChurchStatus =
  "trial" | "active" | "past_due" | "suspended" | "canceled";
export type ChurchAccount = {
  churchId: string;
  status: ChurchStatus;
  trialEndsAt: string | null;
  plan: string | null;
  /** Ações da liderança liberadas. */
  active: boolean;
};

export function readAccount(db: DB, churchId: string): ChurchAccount | null {
  const row = db
    .prepare("SELECT status,trial_ends_at,plan FROM churches WHERE id=?")
    .get(churchId) as
    | {
        status: ChurchStatus;
        trial_ends_at: number | null;
        plan: string | null;
      }
    | undefined;
  if (!row) return null;
  const active =
    row.status === "active" ||
    row.status === "past_due" ||
    (row.status === "trial" && (row.trial_ends_at ?? 0) > Date.now());
  return {
    churchId,
    status: row.status,
    trialEndsAt: row.trial_ends_at
      ? new Date(row.trial_ends_at).toISOString()
      : null,
    plan: row.plan,
    active,
  };
}

/** Recusa ações da liderança quando o teste venceu ou a assinatura está inativa. */
export function requireActiveChurch(db: DB, churchId: string) {
  const account = readAccount(db, churchId);
  if (account && !account.active)
    throw new HttpError(
      402,
      account.status === "trial"
        ? "O período de teste desta igreja terminou. A administração pode assinar pelo painel do Elo."
        : "A assinatura desta igreja está inativa. A administração pode regularizar pelo painel do Elo.",
      "SUBSCRIPTION_INACTIVE",
    );
}

const readChurch = (data: string) => JSON.parse(data) as Church;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const inviteCode = () =>
  Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(
    "",
  );
const slugify = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "igreja";

export function churchAccountRoutes(
  db: DB,
  options: { trialDays: number; platformAdmins: string[] },
) {
  const r = Router();
  const signupPerIp = createLimiter(10, 3_600_000),
    invitePerIp = createLimiter(60, 3_600_000);
  const ip = (q: Request) => q.ip || "?";

  /** Diretório: igrejas públicas e as da própria pessoa (sem expor igrejas privadas). */
  r.get("/churches", (q, s) => {
    const user = getIdentity(db, q);
    const rows = db
      .prepare(
        "SELECT data FROM churches WHERE listed=1 OR id IN (SELECT church_id FROM memberships WHERE user_id=?) ORDER BY rowid",
      )
      .all(user?.id ?? "") as { data: string }[];
    s.json(rows.map((row) => readChurch(row.data)));
  });

  /** Dados públicos de uma igreja (por exemplo, ao abrir um culto pelo código). */
  r.get("/churches/:churchId", (q, s) => {
    const row = db
      .prepare("SELECT data FROM churches WHERE id=?")
      .get(String(q.params.churchId)) as { data: string } | undefined;
    if (!row) throw new HttpError(404, "Igreja não encontrada.");
    s.json(readChurch(row.data));
  });

  /** Cadastro autônomo: a pessoa cria a igreja, vira administradora e começa o teste. */
  r.post("/churches", (q, s) => {
    const user = requireIdentity(getIdentity(db, q));
    if (!user.displayName)
      throw new HttpError(400, "Informe seu nome antes de cadastrar a igreja.");
    if (!signupPerIp(ip(q)))
      throw new HttpError(429, "Muitos cadastros. Aguarde.", "RATE_LIMITED");
    const v = z
      .object({
        name: z.string().trim().min(3).max(100),
        city: z.string().trim().min(2).max(100),
        description: z.string().trim().max(200).default(""),
      })
      .parse(q.body);
    const trials = db
      .prepare(
        "SELECT COUNT(*) AS n FROM churches WHERE created_by=? AND status='trial'",
      )
      .get(user.id) as { n: number };
    if (trials.n >= 2)
      throw new HttpError(
        409,
        "Você já tem igrejas em período de teste. Assine uma delas para cadastrar outra.",
      );
    let id = slugify(v.name);
    while (db.prepare("SELECT 1 FROM churches WHERE id=?").get(id))
      id = slugify(v.name).slice(0, 26) + "-" + randomInt(1000, 9999);
    const church: Church = {
      id,
      name: v.name,
      city: v.city,
      description: v.description,
      initials: initialsFor(v.name),
    };
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        "INSERT INTO churches (id,data,status,trial_ends_at,listed,created_by,created_at) VALUES (?,?,'trial',?,0,?,?)",
      ).run(
        id,
        JSON.stringify(church),
        Date.now() + options.trialDays * 86_400_000,
        user.id,
        new Date().toISOString(),
      );
      db.prepare("INSERT INTO memberships VALUES (?,?,'approved',?,1)").run(
        user.id,
        id,
        JSON.stringify(LEADERSHIP),
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    s.status(201).json({ church, account: readAccount(db, id) });
  });

  r.get("/churches/:churchId/account", (q, s) => {
    const church = String(q.params.churchId);
    // Sem exigir igreja ativa: a administração precisa ver a situação para regularizar.
    const user = requireIdentity(getIdentity(db, q));
    const m = getMembership(db, user.id, church);
    if (!m || m.status !== "approved" || !m.roles.includes("admin"))
      throw new HttpError(404, "Igreja não encontrada.");
    s.json(readAccount(db, church));
  });

  // Convites para membros entrarem na igreja.
  r.get("/churches/:churchId/invites", (q, s) => {
    const church = String(q.params.churchId);
    requireRole(db, getIdentity(db, q), church, ["admin"]);
    s.json(
      db
        .prepare(
          "SELECT code,expires_at,max_uses,uses,auto_approve,created_at FROM church_invite_codes WHERE church_id=? AND revoked=0 ORDER BY created_at DESC",
        )
        .all(church)
        .map((row) => ({
          code: row.code,
          expiresAt: row.expires_at
            ? new Date(Number(row.expires_at)).toISOString()
            : null,
          maxUses: row.max_uses,
          uses: row.uses,
          autoApprove: !!row.auto_approve,
          createdAt: row.created_at,
        })),
    );
  });
  r.post("/churches/:churchId/invites", (q, s) => {
    const church = String(q.params.churchId),
      user = getIdentity(db, q);
    requireRole(db, user, church, ["admin"]);
    const v = z
      .object({
        autoApprove: z.boolean().default(false),
        days: z.number().int().min(1).max(365).nullable().default(30),
        maxUses: z.number().int().min(1).max(10_000).nullable().default(null),
      })
      .parse(q.body);
    const code = inviteCode();
    db.prepare(
      "INSERT INTO church_invite_codes (code,church_id,created_by,created_at,expires_at,max_uses,uses,auto_approve,revoked) VALUES (?,?,?,?,?,?,0,?,0)",
    ).run(
      code,
      church,
      user!.id,
      new Date().toISOString(),
      v.days ? Date.now() + v.days * 86_400_000 : null,
      v.maxUses,
      Number(v.autoApprove),
    );
    s.status(201).json({ code });
  });
  r.delete("/churches/:churchId/invites/:code", (q, s) => {
    const church = String(q.params.churchId);
    requireRole(db, getIdentity(db, q), church, ["admin"]);
    db.prepare(
      "UPDATE church_invite_codes SET revoked=1 WHERE code=? AND church_id=?",
    ).run(String(q.params.code).toUpperCase(), church);
    s.json({ ok: true });
  });

  const validInvite = (raw: string) => {
    const row = db
      .prepare("SELECT * FROM church_invite_codes WHERE code=? AND revoked=0")
      .get(raw.trim().toUpperCase()) as
      | {
          code: string;
          church_id: string;
          expires_at: number | null;
          max_uses: number | null;
          uses: number;
          auto_approve: number;
        }
      | undefined;
    if (
      !row ||
      (row.expires_at && row.expires_at <= Date.now()) ||
      (row.max_uses !== null && row.uses >= row.max_uses)
    )
      throw new HttpError(
        404,
        "Convite inválido ou expirado.",
        "INVALID_INVITE",
      );
    return row;
  };
  r.get("/invites/:code", (q, s) => {
    if (!invitePerIp(ip(q)))
      throw new HttpError(429, "Muitas tentativas. Aguarde.", "RATE_LIMITED");
    const invite = validInvite(String(q.params.code));
    const row = db
      .prepare("SELECT data FROM churches WHERE id=?")
      .get(invite.church_id) as { data: string };
    s.json({
      church: readChurch(row.data),
      autoApprove: !!invite.auto_approve,
    });
  });
  r.post("/invites/:code/accept", (q, s) => {
    const user = requireIdentity(getIdentity(db, q));
    if (!invitePerIp(ip(q)))
      throw new HttpError(429, "Muitas tentativas. Aguarde.", "RATE_LIMITED");
    const invite = validInvite(String(q.params.code));
    const current = getMembership(db, user.id, invite.church_id);
    if (!current) {
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare(
          "INSERT INTO memberships VALUES (?,?,?,'[\"member\"]',0)",
        ).run(
          user.id,
          invite.church_id,
          invite.auto_approve ? "approved" : "pending",
        );
        db.prepare(
          "UPDATE church_invite_codes SET uses=uses+1 WHERE code=?",
        ).run(invite.code);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    } else if (current.status === "pending" && invite.auto_approve)
      db.prepare(
        "UPDATE memberships SET status='approved' WHERE user_id=? AND church_id=?",
      ).run(user.id, invite.church_id);
    s.json({
      churchId: invite.church_id,
      membership: getMembership(db, user.id, invite.church_id),
    });
  });

  // Console da plataforma: apenas metadados comerciais, nunca dados internos da igreja.
  const requirePlatform = (q: Request) => {
    const user = requireIdentity(getIdentity(db, q));
    if (!user.email || !options.platformAdmins.includes(user.email))
      throw new HttpError(404, "Recurso não encontrado.");
    return user;
  };
  r.get("/platform/churches", (q, s) => {
    requirePlatform(q);
    const rows = db
      .prepare(
        "SELECT c.id,c.data,c.listed,c.created_at,(SELECT COUNT(*) FROM memberships m WHERE m.church_id=c.id AND m.status='approved') AS members FROM churches c ORDER BY c.rowid DESC",
      )
      .all() as {
      id: string;
      data: string;
      listed: number;
      created_at: string | null;
      members: number;
    }[];
    s.json(
      rows.map((row) => ({
        ...readChurch(row.data),
        account: readAccount(db, row.id),
        listed: !!row.listed,
        members: row.members,
        createdAt: row.created_at,
      })),
    );
  });
  /** Interessados captados pelo site de vendas. */
  r.get("/platform/leads", (q, s) => {
    requirePlatform(q);
    s.json(
      db
        .prepare(
          "SELECT id,name,email,church,city,size,message,created_at AS createdAt,handled FROM leads ORDER BY id DESC LIMIT 500",
        )
        .all()
        .map((l) => ({ ...l, handled: !!l.handled })),
    );
  });
  r.patch("/platform/leads/:id", (q, s) => {
    requirePlatform(q);
    const { handled } = z.object({ handled: z.boolean() }).parse(q.body);
    const out = db
      .prepare("UPDATE leads SET handled=? WHERE id=?")
      .run(Number(handled), Number(q.params.id));
    if (!out.changes) throw new HttpError(404, "Contato não encontrado.");
    s.json({ ok: true });
  });
  r.patch("/platform/churches/:churchId", (q, s) => {
    requirePlatform(q);
    const church = String(q.params.churchId);
    if (!readAccount(db, church))
      throw new HttpError(404, "Igreja não encontrada.");
    const v = z
      .object({
        status: z
          .enum(["trial", "active", "past_due", "suspended", "canceled"])
          .optional(),
        trialEndsAt: z.iso.datetime().nullable().optional(),
        listed: z.boolean().optional(),
        plan: z.string().max(40).nullable().optional(),
      })
      .parse(q.body);
    if (v.status)
      db.prepare("UPDATE churches SET status=? WHERE id=?").run(
        v.status,
        church,
      );
    if (v.trialEndsAt !== undefined)
      db.prepare("UPDATE churches SET trial_ends_at=? WHERE id=?").run(
        v.trialEndsAt ? Date.parse(v.trialEndsAt) : null,
        church,
      );
    if (v.listed !== undefined)
      db.prepare("UPDATE churches SET listed=? WHERE id=?").run(
        Number(v.listed),
        church,
      );
    if (v.plan !== undefined)
      db.prepare("UPDATE churches SET plan=? WHERE id=?").run(v.plan, church);
    s.json(readAccount(db, church));
  });
  return r;
}
