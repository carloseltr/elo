import type { DB } from "../db";
import { requireActiveChurch } from "../church/accounts";
import type { Membership, Role, Identity } from "../../src/shared/contracts";
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "REQUEST_ERROR",
  ) {
    super(message);
  }
}
export function getMembership(
  db: DB,
  userId: string,
  churchId: string,
): Membership | null {
  const row = db
    .prepare("SELECT * FROM memberships WHERE user_id=? AND church_id=?")
    .get(userId, churchId) as
    | { status: Membership["status"]; roles: string; prayer_team: number }
    | undefined;
  return row
    ? {
        userId,
        churchId,
        status: row.status,
        roles: JSON.parse(row.roles),
        prayerTeam: !!row.prayer_team,
      }
    : null;
}
export function requireIdentity(user: Identity | null): Identity {
  if (!user)
    throw new HttpError(
      401,
      "Entre na sua conta para continuar.",
      "AUTH_REQUIRED",
    );
  return user;
}
export function requireRole(
  db: DB,
  user: Identity | null,
  churchId: string,
  roles: Role[] = [],
) {
  const u = requireIdentity(user),
    m = getMembership(db, u.id, churchId);
  if (!m) throw new HttpError(404, "Igreja não encontrada.");
  if (m.status !== "approved")
    throw new HttpError(403, "Seu vínculo aguarda aprovação.");
  if (
    roles.length &&
    !m.roles.includes("admin") &&
    !roles.some((r) => m.roles.includes(r))
  )
    throw new HttpError(403, "Você não tem permissão para esta ação.");
  // Ações da liderança dependem de teste vigente ou assinatura ativa.
  if (roles.length) requireActiveChurch(db, churchId);
  return m;
}
