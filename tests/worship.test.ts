import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { createApp } from "../server/app";
describe("worship publication", () => {
  let app: ReturnType<typeof createApp>;
  let admin: ReturnType<typeof request.agent>;
  let op: ReturnType<typeof request.agent>;
  beforeEach(async () => {
    app = createApp({ dbPath: ":memory:", demoMode: true });
    admin = request.agent(app);
    op = request.agent(app);
    await admin.post("/api/demo/sessions").send({ profile: "admin" });
    await op.post("/api/demo/sessions").send({ profile: "operator" });
  });
  afterEach(() => app.locals.db.close());
  const cmd = (sequence = 0, id = "req-1") => ({
    expectedSequence: sequence,
    requestId: id,
    item: { id: "joao-15-5" },
  });
  it("persists canonical text and snapshot for late arrivals", async () => {
    const r = await admin
      .post("/api/worship/culto-esperanca/publish")
      .send(cmd());
    expect(r.status).toBe(200);
    expect(r.body.sequence).toBe(1);
    const late = await request(app).get("/api/worship/by-code/ELO123");
    expect(late.body.current.reference).toBe("João 15:5");
    expect(late.body.sequence).toBe(1);
  });
  it("rejects operators without control and stale commands", async () => {
    expect(
      (await op.post("/api/worship/culto-esperanca/publish").send(cmd()))
        .status,
    ).toBe(409);
    await admin.post("/api/worship/culto-esperanca/publish").send(cmd());
    expect(
      (
        await admin
          .post("/api/worship/culto-esperanca/publish")
          .send(cmd(0, "stale"))
      ).status,
    ).toBe(409);
  });
  it("does not publish duplicate requests twice", async () => {
    await admin.post("/api/worship/culto-esperanca/publish").send(cmd());
    const duplicate = await admin
      .post("/api/worship/culto-esperanca/publish")
      .send(cmd());
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.sequence).toBe(1);
  });
  it("takes control explicitly and rejects revoked operators", async () => {
    expect(
      (await op.post("/api/worship/culto-esperanca/claim").send({})).status,
    ).toBe(200);
    expect(
      (await admin.post("/api/worship/culto-esperanca/publish").send(cmd(1)))
        .status,
    ).toBe(409);
    app.locals.db
      .prepare(
        "UPDATE memberships SET roles='[\"member\"]' WHERE user_id='operator'",
      )
      .run();
    expect(
      (await op.post("/api/worship/culto-esperanca/publish").send(cmd(1)))
        .status,
    ).toBe(403);
  });
  it("rejects ended sessions and invalid catalog items", async () => {
    expect(
      (
        await admin.post("/api/worship/culto-esperanca/publish").send({
          expectedSequence: 0,
          requestId: "invalid",
          item: { id: "invented", text: "fake" },
        })
      ).status,
    ).toBe(400);
    await admin.post("/api/worship/culto-esperanca/end").send({});
    expect(
      (await admin.post("/api/worship/culto-esperanca/publish").send(cmd(1)))
        .status,
    ).toBe(409);
  });
  it("creates distinct public sessions", async () => {
    const a = await admin
      .post("/api/churches/esperanca/worship")
      .send({ title: "Culto da noite" });
    expect(a.status).toBe(201);
    expect(a.body.code).toHaveLength(6);
    expect(
      (await request(app).get("/api/worship/by-code/" + a.body.code)).body
        .title,
    ).toBe("Culto da noite");
  });
});
describe("prepared worship sequence", () => {
  it("stores a private script without changing the public item", async () => {
    const app = createApp({ dbPath: ":memory:", demoMode: true }),
      admin = request.agent(app);
    await admin.post("/api/demo/sessions").send({ profile: "admin" });
    const add = await admin
      .post("/api/worship/culto-esperanca/queue")
      .send({ itemId: "salmos-23" });
    expect(add.status).toBe(201);
    const queue = await admin.get("/api/worship/culto-esperanca/queue");
    expect(queue.body[0].item.reference).toBe("Salmos 23");
    expect(
      (await request(app).get("/api/worship/culto-esperanca/queue")).status,
    ).toBe(401);
    expect(
      (await request(app).get("/api/worship/culto-esperanca")).body.current
        .reference,
    ).toBe("João 15:5");
    await admin.delete("/api/worship/culto-esperanca/queue/" + add.body.id);
    expect(
      (await admin.get("/api/worship/culto-esperanca/queue")).body,
    ).toEqual([]);
    app.locals.db.close();
  });
});
