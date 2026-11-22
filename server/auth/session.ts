import type { Request } from "express";
import type { DB } from "../db";
import type { Identity } from "../../src/shared/contracts";
export function tokenFrom(req: Request) {
  return (
    req.headers.cookie
      ?.split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith("elo_session="))
      ?.slice(12) || ""
  );
}
export function getIdentity(db: DB, req: Request): Identity | null {
  const row = db
    .prepare(
      "SELECT users.id,users.display_name FROM auth_sessions JOIN users ON users.id=auth_sessions.user_id WHERE token=? AND expires_at>?",
    )
    .get(tokenFrom(req), Date.now()) as
    { id: string; display_name: string } | undefined;
  return row ? { id: row.id, displayName: row.display_name } : null;
}
