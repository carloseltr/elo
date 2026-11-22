import { Router } from "express";
import { randomUUID, randomBytes } from "node:crypto";
import { z } from "zod";
import type { DB } from "../db";
import { getIdentity } from "../auth/session";
import { requireRole, HttpError } from "../auth/authorization";
import { lookupCatalogItem } from "../library/catalog";
import { readWorship } from "./repository";
import { createStreams } from "./stream";
export function worshipRoutes(db: DB) {
  const r = Router(),
    streams = createStreams();
  r.get("/churches/:churchId/worship", (q, s) =>
    s.json(
      db
        .prepare("SELECT id FROM worship WHERE church_id=? ORDER BY rowid DESC")
        .all(String(q.params.churchId))
        .map((row) => readWorship(db, String(row.id))),
    ),
  );
  r.post("/churches/:churchId/worship", (q, s) => {
    const user = getIdentity(db, q),
      church = String(q.params.churchId);
    requireRole(db, user, church, ["operator"]);
    const { title } = z
      .object({ title: z.string().trim().min(3).max(100) })
      .parse(q.body);
    const id = randomUUID(),
      code = randomBytes(3).toString("hex").toUpperCase();
    db.prepare("INSERT INTO worship VALUES (?,?,?,?,'live',0,?,NULL)").run(
      id,
      church,
      code,
      title,
      user!.id,
    );
    s.status(201).json(readWorship(db, id));
  });
  r.get("/worship/by-code/:code", (q, s) => {
    const row = db
      .prepare("SELECT id FROM worship WHERE code=?")
      .get(String(q.params.code).trim().toUpperCase());
    if (!row) throw new HttpError(404, "Código de culto não encontrado.");
    s.json(readWorship(db, String(row.id)));
  });
  r.get("/worship/:id", (q, s) => s.json(readWorship(db, String(q.params.id))));
  r.get("/worship/:id/events", (q, s) => {
    const state = readWorship(db, String(q.params.id));
    streams.subscribe(state.id, s, state);
  });
  r.post("/worship/:id/claim", (q, s) => {
    const state = readWorship(db, String(q.params.id)),
      user = getIdentity(db, q);
    requireRole(db, user, state.churchId, ["operator"]);
    if (state.status === "ended")
      throw new HttpError(409, "Este culto foi encerrado.");
    db.prepare(
      "UPDATE worship SET operator_id=?,sequence=sequence+1 WHERE id=?",
    ).run(user!.id, state.id);
    const next = readWorship(db, state.id);
    streams.publish(next);
    s.json(next);
  });
  r.post("/worship/:id/publish", (q, s) => {
    const state = readWorship(db, String(q.params.id)),
      user = getIdentity(db, q);
    requireRole(db, user, state.churchId, ["operator"]);
    if (state.status === "ended")
      throw new HttpError(409, "Este culto foi encerrado.");
    if (state.operatorId !== user!.id)
      throw new HttpError(
        409,
        "Outro operador está conduzindo. Assuma o controle antes de publicar.",
      );
    const cmd = z
      .object({
        expectedSequence: z.number().int().nonnegative(),
        requestId: z.string().min(1).max(100),
        item: z.object({ id: z.string().max(100) }),
      })
      .parse(q.body);
    const existing = db
      .prepare(
        "SELECT id FROM worship_events WHERE session_id=? AND request_id=?",
      )
      .get(state.id, cmd.requestId);
    if (existing) {
      s.json(state);
      return;
    }
    const item = lookupCatalogItem(cmd.item.id);
    if (!item)
      throw new HttpError(400, "Selecione uma referência do catálogo.");
    db.exec("BEGIN IMMEDIATE");
    try {
      const update = db
        .prepare(
          "UPDATE worship SET current=?,sequence=sequence+1 WHERE id=? AND sequence=? AND operator_id=? AND status='live'",
        )
        .run(JSON.stringify(item), state.id, cmd.expectedSequence, user!.id);
      if (!update.changes)
        throw new HttpError(
          409,
          "O culto foi atualizado. Confira o item atual e tente novamente.",
        );
      db.prepare("INSERT INTO worship_events VALUES (?,?,?,?,?,?,?)").run(
        randomUUID(),
        state.id,
        cmd.requestId,
        user!.id,
        cmd.expectedSequence + 1,
        JSON.stringify(item),
        new Date().toISOString(),
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    const next = readWorship(db, state.id);
    streams.publish(next);
    s.json(next);
  });
  r.post("/worship/:id/end", (q, s) => {
    const state = readWorship(db, String(q.params.id)),
      user = getIdentity(db, q);
    requireRole(db, user, state.churchId, ["operator"]);
    if (state.operatorId !== user!.id)
      throw new HttpError(409, "Assuma o controle antes de encerrar.");
    db.prepare(
      "UPDATE worship SET status='ended',sequence=sequence+1 WHERE id=?",
    ).run(state.id);
    const next = readWorship(db, state.id);
    streams.publish(next);
    s.json(next);
  });
  r.get("/worship/:id/queue", (q, s) => {
    const state = readWorship(db, String(q.params.id));
    requireRole(db, getIdentity(db, q), state.churchId, ["operator"]);
    s.json(
      db
        .prepare(
          "SELECT * FROM worship_queue WHERE session_id=? ORDER BY position",
        )
        .all(state.id)
        .map((row) => ({
          id: row.id,
          item: lookupCatalogItem(String(row.item_id)),
        })),
    );
  });
  r.post("/worship/:id/queue", (q, s) => {
    const state = readWorship(db, String(q.params.id));
    requireRole(db, getIdentity(db, q), state.churchId, ["operator"]);
    const { itemId } = z.object({ itemId: z.string() }).parse(q.body);
    const item = lookupCatalogItem(itemId);
    if (!item) throw new HttpError(400, "Referência não disponível.");
    const id = randomUUID(),
      position = Number(
        db
          .prepare(
            "SELECT COALESCE(MAX(position),0)+1 AS next FROM worship_queue WHERE session_id=?",
          )
          .get(state.id)?.next,
      );
    db.prepare("INSERT INTO worship_queue VALUES (?,?,?,?)").run(
      id,
      state.id,
      itemId,
      position,
    );
    s.status(201).json({ id, item });
  });
  r.delete("/worship/:id/queue/:queueId", (q, s) => {
    const state = readWorship(db, String(q.params.id));
    requireRole(db, getIdentity(db, q), state.churchId, ["operator"]);
    db.prepare("DELETE FROM worship_queue WHERE id=? AND session_id=?").run(
      String(q.params.queueId),
      state.id,
    );
    s.json({ ok: true });
  });
  return r;
}
