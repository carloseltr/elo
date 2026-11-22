import { Router } from "express";
import { z } from "zod";
import type { DB } from "../db";
import { getIdentity } from "../auth/session";
import { requireRole, getMembership, HttpError } from "../auth/authorization";
export function adminRoutes(db: DB) {
  const r = Router();
  r.post("/churches/:churchId/memberships", (q, s) => {
    const church = String(q.params.churchId);
    requireRole(db, getIdentity(db, q), church, ["admin"]);
    const v = z
      .object({
        userId: z.string(),
        status: z.enum(["pending", "approved"]),
        roles: z
          .array(
            z.enum(["member", "group_leader", "editor", "operator", "admin"]),
          )
          .max(5),
        prayerTeam: z.boolean().optional(),
      })
      .parse(q.body);
    const current = getMembership(db, v.userId, church);
    if (!current) throw new HttpError(404, "Vínculo não encontrado.");
    if (
      current.status === "approved" &&
      current.roles.includes("admin") &&
      (v.status !== "approved" || !v.roles.includes("admin"))
    ) {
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
    db.prepare(
      "UPDATE memberships SET status=?,roles=?,prayer_team=? WHERE user_id=? AND church_id=?",
    ).run(
      v.status,
      JSON.stringify([...new Set(v.roles)]),
      v.prayerTeam === undefined
        ? Number(current.prayerTeam)
        : Number(v.prayerTeam),
      v.userId,
      church,
    );
    s.json(getMembership(db, v.userId, church));
  });
  return r;
}
