import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { DB } from "../db";
import { getIdentity } from "../auth/session";
import { HttpError, requireIdentity } from "../auth/authorization";
import { readContent } from "../community/content";
const schema = z.object({
  title: z.string().trim().min(1).max(160),
  body: z.string().max(10000).default(""),
  reference: z.string().max(160).optional(),
  itemId: z.string().max(100).optional(),
});
export function personalRoutes(db: DB) {
  const r = Router();
  for (const kind of ["notes", "favorites", "journal"]) {
    const path = "/me/" + kind;
    r.get(path, (q, s) => {
      const u = requireIdentity(getIdentity(db, q));
      s.json(
        db
          .prepare(
            "SELECT data FROM personal WHERE user_id=? AND kind=? ORDER BY rowid DESC",
          )
          .all(u.id, kind)
          .map((row) => JSON.parse(String(row.data))),
      );
    });
    r.post(path, (q, s) => {
      const u = requireIdentity(getIdentity(db, q)),
        value = schema.parse(q.body),
        c = {
          ...value,
          id: randomUUID(),
          kind,
          createdAt: new Date().toISOString(),
        };
      db.prepare("INSERT INTO personal VALUES (?,?,?,?)").run(
        c.id,
        u.id,
        kind,
        JSON.stringify(c),
      );
      s.status(201).json(c);
    });
    r.patch(path + "/:id", (q, s) => {
      const u = requireIdentity(getIdentity(db, q)),
        row = db
          .prepare(
            "SELECT data FROM personal WHERE id=? AND user_id=? AND kind=?",
          )
          .get(String(q.params.id), u.id, kind);
      if (!row) throw new HttpError(404, "Registro não encontrado.");
      const c = {
        ...JSON.parse(String(row.data)),
        ...schema.partial().parse(q.body),
      };
      db.prepare("UPDATE personal SET data=? WHERE id=? AND user_id=?").run(
        JSON.stringify(c),
        String(q.params.id),
        u.id,
      );
      s.json(c);
    });
    r.delete(path + "/:id", (q, s) => {
      const u = requireIdentity(getIdentity(db, q));
      const result = db
        .prepare("DELETE FROM personal WHERE id=? AND user_id=? AND kind=?")
        .run(String(q.params.id), u.id, kind);
      if (!result.changes) throw new HttpError(404, "Registro não encontrado.");
      s.json({ ok: true });
    });
  }
  r.get("/me/progress", (q, s) => {
    const u = requireIdentity(getIdentity(db, q));
    s.json(
      db
        .prepare("SELECT plan_id,day FROM progress WHERE user_id=?")
        .all(u.id)
        .map((row) => ({ planId: row.plan_id, day: row.day })),
    );
  });
  r.post("/me/progress", (q, s) => {
    const u = requireIdentity(getIdentity(db, q)),
      v = z
        .object({
          planId: z.string(),
          day: z.number().int().positive(),
          completed: z.boolean(),
        })
        .parse(q.body),
      plan = readContent(db, v.planId);
    if (
      plan.kind !== "plans" ||
      plan.status !== "published" ||
      !plan.days ||
      v.day > plan.days.length
    )
      throw new HttpError(400, "Dia de leitura não disponível.");
    if (v.completed)
      db.prepare("INSERT OR IGNORE INTO progress VALUES (?,?,?)").run(
        u.id,
        v.planId,
        v.day,
      );
    else
      db.prepare(
        "DELETE FROM progress WHERE user_id=? AND plan_id=? AND day=?",
      ).run(u.id, v.planId, v.day);
    s.json({ ok: true });
  });
  return r;
}
