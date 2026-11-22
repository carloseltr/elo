import type { Request } from "express";
import { createHash, randomBytes } from "node:crypto";
import type { DB } from "../db";
import type { Identity } from "../../src/shared/contracts";

export const SESSION_COOKIE = "elo_session";
export const DEMO_SESSION_MS = 86_400_000;
export const ACCOUNT_SESSION_MS = 30 * 86_400_000;

/** O banco guarda somente o hash do token de sessão. */
export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export function isSameOrigin(req: Request) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

function bearerFrom(req: Request) {
  const match = /^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(
    req.headers.authorization || "",
  );
  return match?.[1] || "";
}

function cookieFrom(req: Request) {
  return (
    req.headers.cookie
      ?.split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith(SESSION_COOKIE + "="))
      ?.slice(SESSION_COOKIE.length + 1) || ""
  );
}

/** Token do app (cabeçalho) ou, só na mesma origem, o cookie da versão web. */
export function tokenFrom(req: Request) {
  return bearerFrom(req) || (isSameOrigin(req) ? cookieFrom(req) : "");
}

export function createSession(db: DB, userId: string, ttl: number) {
  const token = randomBytes(32).toString("base64url");
  db.prepare("DELETE FROM auth_sessions WHERE expires_at<=?").run(Date.now());
  db.prepare("INSERT INTO auth_sessions VALUES (?,?,?)").run(
    hashToken(token),
    userId,
    Date.now() + ttl,
  );
  return token;
}

export function revokeSession(db: DB, req: Request) {
  const token = tokenFrom(req);
  if (token)
    db.prepare("DELETE FROM auth_sessions WHERE token=?").run(hashToken(token));
}

export function getIdentity(db: DB, req: Request): Identity | null {
  const token = tokenFrom(req);
  if (!token) return null;
  const row = db
    .prepare(
      "SELECT users.id,users.display_name,users.email FROM auth_sessions JOIN users ON users.id=auth_sessions.user_id WHERE token=? AND expires_at>?",
    )
    .get(hashToken(token), Date.now()) as
    { id: string; display_name: string; email: string | null } | undefined;
  return row
    ? {
        id: row.id,
        displayName: row.display_name,
        ...(row.email ? { email: row.email } : {}),
      }
    : null;
}
