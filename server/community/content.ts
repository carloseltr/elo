import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { DB } from "../db";
import type { Content } from "../../src/shared/contracts";
import { getIdentity } from "../auth/session";
import { HttpError, requireRole, getMembership } from "../auth/authorization";
export const contentSchema = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(3).max(12000),
  status: z.enum(["draft", "published"]).default("published"),
  reference: z.string().max(100).optional(),
  category: z.string().max(60).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  location: z.string().max(160).optional(),
  leaderId: z.string().max(100).optional(),
  members: z.array(z.string().max(100)).max(200).optional(),
  groupId: z.string().max(100).optional(),
  days: z
    .array(
      z.object({
        title: z.string().min(1).max(120),
        body: z.string().min(1).max(5000),
        reference: z.string().max(100),
      }),
    )
    .min(1)
    .max(365)
    .optional(),
});
export function readContent(db: DB, id: string): Content {
  const row = db.prepare("SELECT data FROM content WHERE id=?").get(id);
  if (!row) throw new HttpError(404, "Conteúdo não encontrado.");
  return JSON.parse(String(row.data));
}
const kinds = [
  "studies",
  "plans",
  "announcements",
  "groups",
  "events",
  "ministries",
  "teams",
];
export function contentRoutes(db: DB) {
  const r = Router();
  for (const kind of kinds) {
    const path = "/churches/:churchId/" + kind;
    r.get(path, (q, s) => {
      const church = String(q.params.churchId),
        user = getIdentity(db, q),
        m = user ? getMembership(db, user.id, church) : null;
      if (["ministries", "teams"].includes(kind)) requireRole(db, user, church);
      const manage = q.query.manage === "1";
      if (manage)
        requireRole(
          db,
          user,
          church,
          ["studies", "plans"].includes(kind)
            ? ["editor"]
            : kind === "groups"
              ? ["admin", "group_leader"]
              : ["admin"],
        );
      const rows = db
        .prepare(
          "SELECT data FROM content WHERE church_id=? AND kind=? ORDER BY rowid DESC",
        )
        .all(church, kind)
        .map((row) => JSON.parse(String(row.data)) as Content)
        .filter((c) => manage || c.status === "published")
        .filter(
          (c) =>
            !manage ||
            kind !== "groups" ||
            m?.roles.includes("admin") ||
            c.leaderId === user?.id,
        );
      s.json(
        rows.map((c) => {
          if (
            !manage &&
            !(
              m?.roles.includes("admin") ||
              (m?.roles.includes("group_leader") && c.leaderId === user?.id)
            )
          ) {
            const { members, ...safe } = c;
            return safe;
          }
          return c;
        }),
      );
    });
    r.post(path, (q, s) => {
      const church = String(q.params.churchId),
        user = getIdentity(db, q);
      requireRole(
        db,
        user,
        church,
        ["studies", "plans"].includes(kind) ? ["editor"] : ["admin"],
      );
      const value = contentSchema.parse(q.body);
      if (kind === "plans" && !value.days?.length)
        throw new HttpError(
          400,
          "Um plano precisa ter ao menos um dia de leitura.",
        );
      validatePeople(value, church);
      const c = {
        ...value,
        id: randomUUID(),
        churchId: church,
        kind,
        author: user!.displayName,
        createdAt: new Date().toISOString(),
      };
      db.prepare("INSERT INTO content VALUES (?,?,?,?)").run(
        c.id,
        church,
        kind,
        JSON.stringify(c),
      );
      s.status(201).json(c);
    });
    r.patch(path + "/:id", (q, s) => {
      const church = String(q.params.churchId),
        c = readContent(db, String(q.params.id)),
        user = getIdentity(db, q);
      if (c.churchId !== church || c.kind !== kind)
        throw new HttpError(404, "Conteúdo não encontrado.");
      if (kind === "groups") {
        const m = requireRole(db, user, church, ["admin", "group_leader"]);
        if (!m.roles.includes("admin") && c.leaderId !== user?.id)
          throw new HttpError(403, "Você não é responsável por este grupo.");
        if (
          !m.roles.includes("admin") &&
          ("members" in q.body || "leaderId" in q.body)
        )
          throw new HttpError(
            403,
            "Somente a administração altera os responsáveis.",
          );
      } else
        requireRole(
          db,
          user,
          church,
          ["studies", "plans"].includes(kind) ? ["editor"] : ["admin"],
        );
      const value = contentSchema.partial().parse(q.body);
      validatePeople(value, church);
      const updated = { ...c, ...value };
      db.prepare("UPDATE content SET data=? WHERE id=?").run(
        JSON.stringify(updated),
        c.id,
      );
      s.json(updated);
    });
    r.delete(path + "/:id", (q, s) => {
      const church = String(q.params.churchId);
      requireRole(
        db,
        getIdentity(db, q),
        church,
        ["studies", "plans"].includes(kind) ? ["editor"] : ["admin"],
      );
      const c = readContent(db, String(q.params.id));
      if (c.churchId !== church || c.kind !== kind)
        throw new HttpError(404, "Conteúdo não encontrado.");
      db.prepare("UPDATE content SET data=? WHERE id=?").run(
        JSON.stringify({ ...c, status: "draft" }),
        c.id,
      );
      s.json({ ok: true });
    });
  }
  function validatePeople(
    value: { leaderId?: string; members?: string[] },
    church: string,
  ) {
    for (const id of [
      ...(value.members || []),
      ...(value.leaderId ? [value.leaderId] : []),
    ]) {
      const m = getMembership(db, id, church);
      if (!m || m.status !== "approved")
        throw new HttpError(400, "Selecione pessoas aprovadas nesta igreja.");
    }
  }
  r.get("/content/:id", (q, s) => {
    const c = readContent(db, String(q.params.id));
    if (["teams", "ministries"].includes(c.kind))
      requireRole(db, getIdentity(db, q), c.churchId);
    if (c.status !== "published")
      requireRole(db, getIdentity(db, q), c.churchId, ["editor"]);
    const { members, ...safe } = c;
    s.json(safe);
  });
  return r;
}
