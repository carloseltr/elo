import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { createApp } from "../server/app";
describe("community permissions and membership", () => {
  let app: ReturnType<typeof createApp>;
  const users: Record<string, ReturnType<typeof request.agent>> = {};
  beforeEach(async () => {
    app = createApp({ dbPath: ":memory:", demoMode: true });
    for (const profile of [
      "member",
      "admin",
      "operator",
      "leader",
      "guest",
      "other",
    ]) {
      users[profile] = request.agent(app);
      await users[profile].post("/api/demo/sessions").send({ profile });
    }
  });
  afterEach(() => app.locals.db.close());
  it("prayer remains private until author consent and moderator approval", async () => {
    const privatePrayer = await users.member
      .post("/api/churches/esperanca/prayers")
      .send({ body: "Pedido confidencial" });
    expect(privatePrayer.status).toBe(201);
    expect(privatePrayer.body.status).toBe("private");
    expect(
      (await users.operator.get("/api/churches/esperanca/prayers")).body,
    ).toHaveLength(0);
    expect(
      (
        await users.admin
          .patch("/api/prayers/" + privatePrayer.body.id)
          .send({ status: "published" })
      ).status,
    ).toBe(409);
    const pending = await users.member
      .post("/api/churches/esperanca/prayers")
      .send({ body: "Pedido para compartilhar", share: true });
    expect(pending.body.status).toBe("pending_publication");
    expect(
      (
        await users.admin
          .patch("/api/prayers/" + pending.body.id)
          .send({ status: "published" })
      ).status,
    ).toBe(200);
    expect(
      (await users.operator.get("/api/churches/esperanca/prayers")).body.map(
        (p: { body: string }) => p.body,
      ),
    ).toEqual(["Pedido para compartilhar"]);
    expect(
      (await users.other.get("/api/churches/esperanca/prayers")).status,
    ).toBe(404);
  });
  it("prevents duplicate event registrations and supports cancellation", async () => {
    await users.member.post("/api/events/evento-encontro/registration");
    await users.member.post("/api/events/evento-encontro/registration");
    expect((await users.member.get("/api/me/registrations")).body).toEqual([
      "evento-encontro",
    ]);
    await users.member.delete("/api/events/evento-encontro/registration");
    expect((await users.member.get("/api/me/registrations")).body).toEqual([]);
  });
  it("approves members without allowing cross-church promotion or loss of last admin", async () => {
    await users.guest.post("/api/churches/esperanca/membership");
    const promoted = await users.admin
      .post("/api/churches/esperanca/memberships")
      .send({ userId: "guest", status: "approved", roles: ["member"] });
    expect(promoted.status).toBe(200);
    expect((await users.guest.get("/api/me")).body.memberships[0].status).toBe(
      "approved",
    );
    expect(
      (
        await users.admin
          .post("/api/churches/caminho/memberships")
          .send({ userId: "other", roles: ["admin"], status: "approved" })
      ).status,
    ).toBe(404);
    expect(
      (
        await users.admin
          .post("/api/churches/esperanca/memberships")
          .send({ userId: "admin", roles: ["member"], status: "approved" })
      ).status,
    ).toBe(409);
  });
  it("restricts group leader changes to assigned groups", async () => {
    expect(
      (
        await users.leader
          .patch("/api/churches/esperanca/groups/grupo-juntos")
          .send({ body: "Encontro atualizado" })
      ).status,
    ).toBe(200);
    const otherGroup = await users.admin
      .post("/api/churches/esperanca/groups")
      .send({
        title: "Outro grupo",
        body: "Encontros semanais",
        status: "published",
        leaderId: "admin",
      });
    expect(
      (
        await users.leader
          .patch("/api/churches/esperanca/groups/" + otherGroup.body.id)
          .send({ body: "Indevido" })
      ).status,
    ).toBe(403);
  });
});
describe("moderation audit and leader workspace", () => {
  it("records moderation time only after consent and returns only own groups to a leader", async () => {
    const app = createApp({ dbPath: ":memory:", demoMode: true }),
      admin = request.agent(app),
      member = request.agent(app),
      leader = request.agent(app);
    for (const [client, profile] of [
      [admin, "admin"],
      [member, "member"],
      [leader, "leader"],
    ] as const)
      await client.post("/api/demo/sessions").send({ profile });
    const prayer = await member
      .post("/api/churches/esperanca/prayers")
      .send({ body: "Exemplo compartilhado", share: true });
    await admin
      .patch("/api/prayers/" + prayer.body.id)
      .send({ status: "published" });
    const list = await admin.get("/api/churches/esperanca/prayers");
    expect(
      list.body.find((p: { id: string }) => p.id === prayer.body.id)
        .moderatedAt,
    ).toMatch(/^\d{4}-\d\d-\d\dT/);
    await admin
      .post("/api/churches/esperanca/groups")
      .send({
        title: "Outro grupo visível",
        body: "Texto de exemplo",
        leaderId: "admin",
        status: "published",
      });
    await leader
      .patch("/api/churches/esperanca/groups/grupo-juntos")
      .send({ status: "draft" });
    const groups = await leader.get("/api/churches/esperanca/groups?manage=1");
    expect(groups.status).toBe(200);
    expect(groups.body.map((g: { id: string }) => g.id)).toEqual([
      "grupo-juntos",
    ]);
    app.locals.db.close();
  });
});
it("leader management includes own drafts and excludes other leaders groups", async () => {
  const app = createApp({ dbPath: ":memory:", demoMode: true }),
    leader = request.agent(app);
  await leader.post("/api/demo/sessions").send({ profile: "leader" });
  await leader
    .patch("/api/churches/esperanca/groups/grupo-juntos")
    .send({ status: "draft" });
  const r = await leader.get("/api/churches/esperanca/groups?manage=1");
  expect(r.status).toBe(200);
  expect(r.body.map((g: { id: string }) => g.id)).toEqual(["grupo-juntos"]);
  app.locals.db.close();
});
