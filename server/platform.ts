import { z } from "zod";
import type { DB } from "./db";

export const churchInput = z.object({
  id: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9][a-z0-9-]{1,40}$/,
      "Identificador: letras, números e hífen.",
    ),
  name: z.string().trim().min(3).max(100),
  city: z.string().trim().min(2).max(100),
  description: z.string().trim().max(200).default(""),
  initials: z.string().trim().min(1).max(3).optional(),
  adminEmail: z.string().trim().toLowerCase().pipe(z.email()),
});

export const LEADERSHIP = ["admin", "operator", "editor", "member"];
export const initialsFor = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || name[0].toUpperCase();

/**
 * Operação da administração da plataforma (executada no servidor):
 * cria a igreja e convida a primeira liderança. O convite vale no primeiro login do e-mail.
 */
export function createChurchWithInvite(db: DB, raw: unknown) {
  const input = churchInput.parse(raw);
  if (db.prepare("SELECT id FROM churches WHERE id=?").get(input.id))
    throw new Error(`Já existe uma igreja com o identificador ${input.id}.`);
  const church = {
    id: input.id,
    name: input.name,
    city: input.city,
    description: input.description,
    initials:
      input.initials?.toUpperCase() ||
      input.name
        .split(/\s+/)
        .filter((w) => w.length > 2)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("") ||
      input.name[0].toUpperCase(),
  };
  let user: { id: string } | undefined;
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      "INSERT INTO churches (id,data,status,created_at) VALUES (?,?,'active',?)",
    ).run(church.id, JSON.stringify(church), new Date().toISOString());
    user = db
      .prepare("SELECT id FROM users WHERE email=?")
      .get(input.adminEmail) as { id: string } | undefined;
    if (user)
      db.prepare("INSERT INTO memberships VALUES (?,?,'approved',?,1)").run(
        user.id,
        church.id,
        JSON.stringify(LEADERSHIP),
      );
    else
      db.prepare("INSERT INTO church_invites VALUES (?,?,?,1,?)").run(
        input.adminEmail,
        church.id,
        JSON.stringify(LEADERSHIP),
        new Date().toISOString(),
      );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return { church, invited: !user ? input.adminEmail : null };
}
