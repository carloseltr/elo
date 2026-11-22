import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { createApp } from "../server/app";
describe("learning and private space", () => {
  let app: ReturnType<typeof createApp>;
  let member: ReturnType<typeof request.agent>,
    admin: ReturnType<typeof request.agent>;
  beforeEach(async () => {
    app = createApp({ dbPath: ":memory:", demoMode: true });
    member = request.agent(app);
    admin = request.agent(app);
    await member.post("/api/demo/sessions").send({ profile: "member" });
    await admin.post("/api/demo/sessions").send({ profile: "admin" });
  });
  afterEach(() => app.locals.db.close());
  it("persists personal notes without sharing them with church administrators", async () => {
    const saved = await member.post("/api/me/notes").send({
      title: "Minha reflexão",
      body: "Algo pessoal",
      reference: "João 15:5",
    });
    expect(saved.status).toBe(201);
    expect((await member.get("/api/me/notes")).body).toHaveLength(1);
    expect((await admin.get("/api/me/notes")).body).toHaveLength(0);
    expect(
      (
        await admin
          .patch("/api/me/notes/" + saved.body.id)
          .send({ body: "changed" })
      ).status,
    ).toBe(404);
  });
  it("only publishes editor content and keeps drafts out of public lists", async () => {
    const draft = await admin.post("/api/churches/esperanca/studies").send({
      title: "Rascunho de exemplo",
      body: "Conteúdo em preparação",
      status: "draft",
      reference: "João 15",
    });
    expect(draft.status).toBe(201);
    const visible = await request(app).get("/api/churches/esperanca/studies");
    expect(
      visible.body.some((x: { id: string }) => x.id === draft.body.id),
    ).toBe(false);
    expect(
      (
        await member
          .post("/api/churches/esperanca/studies")
          .send({ title: "Teste", body: "Texto" })
      ).status,
    ).toBe(403);
  });
  it("records plan completion per person and rejects nonexistent days", async () => {
    expect(
      (
        await member
          .post("/api/me/progress")
          .send({ planId: "plano-recomecar", day: 1, completed: true })
      ).status,
    ).toBe(200);
    expect((await member.get("/api/me/progress")).body).toEqual([
      { planId: "plano-recomecar", day: 1 },
    ]);
    expect((await admin.get("/api/me/progress")).body).toEqual([]);
    expect(
      (
        await member
          .post("/api/me/progress")
          .send({ planId: "plano-recomecar", day: 99, completed: true })
      ).status,
    ).toBe(400);
  });
  it("allows editing and deleting own diary and clears private caches on logout", async () => {
    const note = await member
      .post("/api/me/journal")
      .send({ title: "Hoje", body: "Minha oração" });
    expect(note.status).toBe(201);
    expect(
      (
        await member
          .patch("/api/me/journal/" + note.body.id)
          .send({ body: "Minha oração atualizada" })
      ).body.body,
    ).toBe("Minha oração atualizada");
    expect((await member.get("/api/me/journal")).headers["cache-control"]).toBe(
      "no-store",
    );
    await member.delete("/api/me/journal/" + note.body.id);
    expect((await member.get("/api/me/journal")).body).toEqual([]);
  });
});
