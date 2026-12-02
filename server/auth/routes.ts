import { Router, type Request, type Response } from "express";
import {
  createHash,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
import type { DB } from "../db";
import type { Mailer } from "./mailer";
import { HttpError, requireIdentity } from "./authorization";
import {
  ACCOUNT_SESSION_MS,
  SESSION_COOKIE,
  createSession,
  getIdentity,
  revokeSession,
} from "./session";

export const CODE_TTL_MS = 10 * 60_000;
export const MAX_CODE_ATTEMPTS = 5;

/** Limite simples em memória (instância única). */
export function createLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string, now = Date.now()) => {
    const recent = (hits.get(key) || []).filter((t) => t > now - windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 10_000)
      for (const [k, v] of hits)
        if (!v.some((t) => t > now - windowMs)) hits.delete(k);
    return true;
  };
}

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
const codeHash = (email: string, code: string) =>
  createHash("sha256")
    .update(email + ":" + code)
    .digest();

export function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
  maxAge: number,
) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: req.secure,
    maxAge,
    path: "/",
  });
}

/**
 * Conta de avaliação das lojas: um único e-mail com código fixo, sem envio de e-mail.
 * Mesmos limites de envio e de tentativas das demais contas.
 */
export type ReviewLogin = { email: string; code: string } | null;

export function authRoutes(
  db: DB,
  mailer: Mailer | null,
  review: ReviewLogin = null,
) {
  const r = Router();
  const perEmailShort = createLimiter(1, 60_000),
    perEmailHour = createLimiter(5, 3_600_000),
    perIpHour = createLimiter(30, 3_600_000),
    verifyPerIp = createLimiter(60, 3_600_000);
  const requireMailer = () => {
    if (!mailer)
      throw new HttpError(
        503,
        "A entrada por e-mail não está configurada neste servidor.",
        "EMAIL_AUTH_DISABLED",
      );
    return mailer;
  };

  r.post("/auth/email/start", async (q, s) => {
    const send = requireMailer();
    const email = emailSchema.parse(q.body?.email);
    if (
      !perIpHour(q.ip || "?") ||
      !perEmailHour(email) ||
      !perEmailShort(email)
    )
      throw new HttpError(
        429,
        "Aguarde um pouco antes de pedir outro código.",
        "RATE_LIMITED",
      );
    const reviewer = review?.email === email;
    const code = reviewer
      ? review!.code
      : String(randomInt(0, 1_000_000)).padStart(6, "0");
    db.prepare(
      "INSERT INTO email_codes VALUES (?,?,?,0) ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash,expires_at=excluded.expires_at,attempts=0",
    ).run(
      email,
      codeHash(email, code).toString("hex"),
      Date.now() + CODE_TTL_MS,
    );
    if (!reviewer)
      try {
        await send.send({
          to: email,
          subject: "Seu código de acesso ao Elo",
          text: `Seu código de acesso ao Elo é ${code}. Ele vale por 10 minutos. Se você não pediu este código, ignore esta mensagem.`,
        });
      } catch (error) {
        db.prepare("DELETE FROM email_codes WHERE email=?").run(email);
        console.error("Falha no envio do código de acesso", error);
        throw new HttpError(
          502,
          "Não foi possível enviar o código agora. Tente novamente.",
          "EMAIL_SEND_FAILED",
        );
      }
    // Mesma resposta para e-mails novos e já cadastrados.
    s.status(202).json({ ok: true });
  });

  r.post("/auth/email/verify", (q, s) => {
    requireMailer();
    const input = z
      .object({
        email: emailSchema,
        code: z
          .string()
          .trim()
          .regex(/^\d{6}$/),
        client: z.enum(["web", "native"]).default("web"),
      })
      .parse(q.body);
    if (!verifyPerIp(q.ip || "?"))
      throw new HttpError(429, "Muitas tentativas. Aguarde.", "RATE_LIMITED");
    const invalid = () =>
      new HttpError(400, "Código inválido ou expirado.", "INVALID_CODE");
    const row = db
      .prepare("SELECT * FROM email_codes WHERE email=?")
      .get(input.email) as
      { code_hash: string; expires_at: number; attempts: number } | undefined;
    if (!row || row.expires_at <= Date.now()) {
      if (row)
        db.prepare("DELETE FROM email_codes WHERE email=?").run(input.email);
      throw invalid();
    }
    if (row.attempts >= MAX_CODE_ATTEMPTS) {
      db.prepare("DELETE FROM email_codes WHERE email=?").run(input.email);
      throw new HttpError(
        429,
        "Muitas tentativas. Solicite um novo código.",
        "TOO_MANY_ATTEMPTS",
      );
    }
    const matches = timingSafeEqual(
      Buffer.from(row.code_hash, "hex"),
      codeHash(input.email, input.code),
    );
    if (!matches) {
      db.prepare(
        "UPDATE email_codes SET attempts=attempts+1 WHERE email=?",
      ).run(input.email);
      throw invalid();
    }
    db.exec("BEGIN IMMEDIATE");
    let userId: string, displayName: string;
    try {
      db.prepare("DELETE FROM email_codes WHERE email=?").run(input.email);
      const user = db
        .prepare("SELECT id,display_name FROM users WHERE email=?")
        .get(input.email) as { id: string; display_name: string } | undefined;
      userId = user?.id || randomUUID();
      displayName = user?.display_name || "";
      if (!user)
        db.prepare(
          "INSERT INTO users (id,display_name,email,created_at) VALUES (?,?,?,?)",
        ).run(userId, "", input.email, new Date().toISOString());
      // Convites da administração da plataforma (ex.: primeira liderança da igreja).
      const invites = db
        .prepare("SELECT * FROM church_invites WHERE email=?")
        .all(input.email) as {
        church_id: string;
        roles: string;
        prayer_team: number;
      }[];
      for (const invite of invites)
        db.prepare(
          "INSERT INTO memberships VALUES (?,?,'approved',?,?) ON CONFLICT(user_id,church_id) DO UPDATE SET status='approved',roles=excluded.roles,prayer_team=MAX(prayer_team,excluded.prayer_team)",
        ).run(userId, invite.church_id, invite.roles, invite.prayer_team);
      db.prepare("DELETE FROM church_invites WHERE email=?").run(input.email);
      revokeSession(db, q);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    const token = createSession(db, userId, ACCOUNT_SESSION_MS);
    const needsProfile = !displayName;
    if (input.client === "native") {
      s.json({ token, needsProfile });
      return;
    }
    setSessionCookie(q, s, token, ACCOUNT_SESSION_MS);
    s.json({ needsProfile });
  });

  r.patch("/me", (q, s) => {
    const user = requireIdentity(getIdentity(db, q));
    const { displayName } = z
      .object({ displayName: z.string().trim().min(2).max(60) })
      .parse(q.body);
    db.prepare("UPDATE users SET display_name=? WHERE id=?").run(
      displayName,
      user.id,
    );
    s.json({ ...user, displayName });
  });

  /** Exclusão da conta pelo próprio usuário (exigência das lojas). */
  r.delete("/me", (q, s) => {
    const user = requireIdentity(getIdentity(db, q));
    z.object({ confirm: z.literal(true) }).parse(q.body);
    deleteAccount(db, user.id);
    s.clearCookie(SESSION_COOKIE, { path: "/" });
    s.json({ ok: true });
  });
  return r;
}

export function deleteAccount(db: DB, userId: string) {
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const sql of [
      "DELETE FROM personal WHERE user_id=?",
      "DELETE FROM progress WHERE user_id=?",
      "DELETE FROM registrations WHERE user_id=?",
      "DELETE FROM prayers WHERE user_id=?",
      "DELETE FROM memberships WHERE user_id=?",
      "DELETE FROM auth_sessions WHERE user_id=?",
      "DELETE FROM user_blocks WHERE user_id=? OR blocked_id=?",
      "UPDATE reports SET reporter_id=NULL WHERE reporter_id=?",
      "UPDATE reports SET resolved_by=NULL WHERE resolved_by=?",
      "UPDATE church_invite_codes SET created_by=NULL WHERE created_by=?",
      // Registros históricos da igreja permanecem, sem identificar a pessoa.
      "UPDATE prayers SET moderator_id=NULL WHERE moderator_id=?",
      "UPDATE worship SET operator_id=NULL WHERE operator_id=?",
      "UPDATE worship_events SET actor_id=NULL WHERE actor_id=?",
    ])
      db.prepare(sql).run(...Array(sql.split("?").length - 1).fill(userId));
    const rows = db
      .prepare("SELECT id,data FROM content WHERE data LIKE ?")
      .all("%" + userId + "%") as { id: string; data: string }[];
    for (const row of rows) {
      const data = JSON.parse(row.data);
      let changed = false;
      if (data.leaderId === userId) {
        delete data.leaderId;
        changed = true;
      }
      if (Array.isArray(data.members) && data.members.includes(userId)) {
        data.members = data.members.filter((m: string) => m !== userId);
        changed = true;
      }
      if (changed)
        db.prepare("UPDATE content SET data=? WHERE id=?").run(
          JSON.stringify(data),
          row.id,
        );
    }
    const email = (
      db.prepare("SELECT email FROM users WHERE id=?").get(userId) as
        { email: string | null } | undefined
    )?.email;
    if (email) db.prepare("DELETE FROM email_codes WHERE email=?").run(email);
    db.prepare("DELETE FROM users WHERE id=?").run(userId);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
