import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { createApp } from "../server/app";

let app: ReturnType<typeof createApp>;
const as = async (profile: string) => {
  const agent = request.agent(app);
  await agent.post("/api/demo/sessions").send({ profile }).expect(200);
  return agent;
};
async function publishedPrayer() {
  const member = await as("member");
  const created = await member
    .post("/api/churches/esperanca/prayers")
    .send({ body: "Pedido compartilhado de exemplo", share: true });
  const admin = await as("admin");
  await admin
    .patch("/api/prayers/" + created.body.id)
    .send({ status: "published" })
    .expect(200);
  return created.body.id as string;
}
beforeEach(() => {
  app = createApp({ dbPath: ":memory:", demoMode: true });
});
afterEach(() => app.locals.db.close());

describe("reporting user content", () => {
  it("lets members report, hides reporter identity and lets moderation hide it", async () => {
    const id = await publishedPrayer();
    const leader = await as("leader");
    await leader
      .post("/api/churches/esperanca/reports")
      .send({ targetKind: "prayer", targetId: id, reason: "ofensivo" })
      .expect(201);
    expect((await leader.get("/api/churches/esperanca/reports")).status).toBe(
      403,
    );
    const admin = await as("admin");
    const list = (await admin.get("/api/churches/esperanca/reports")).body;
    expect(list).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain("leader");
    await admin
      .post("/api/reports/" + list[0].id + "/resolve")
      .send({ action: "hide" })
      .expect(200);
    const prayers = (await leader.get("/api/churches/esperanca/prayers")).body;
    expect(prayers.some((p: { id: string }) => p.id === id)).toBe(false);
    expect((await admin.get("/api/churches/esperanca/reports")).body).toEqual(
      [],
    );
  });
  it("hides reported church content by returning it to draft", async () => {
    const member = await as("member");
    await member
      .post("/api/churches/esperanca/reports")
      .send({
        targetKind: "content",
        targetId: "aviso-acolhimento",
        reason: "spam",
      })
      .expect(201);
    const admin = await as("admin");
    const [report] = (await admin.get("/api/churches/esperanca/reports")).body;
    await admin
      .post("/api/reports/" + report.id + "/resolve")
      .send({ action: "hide" })
      .expect(200);
    const list = (await member.get("/api/churches/esperanca/announcements"))
      .body;
    expect(list.some((c: { id: string }) => c.id === "aviso-acolhimento")).toBe(
      false,
    );
  });
  it("does not accept reports across churches or on private items", async () => {
    const id = await publishedPrayer();
    const other = await as("other");
    expect(
      (
        await other
          .post("/api/churches/caminho/reports")
          .send({ targetKind: "prayer", targetId: id, reason: "spam" })
      ).status,
    ).toBe(404);
    const admin = await as("admin");
    const reports = await admin.get("/api/churches/caminho/reports");
    expect(reports.status).toBe(404);
    const member = await as("member");
    const priv = await member
      .post("/api/churches/esperanca/prayers")
      .send({ body: "Privado de exemplo" });
    const leader = await as("leader");
    expect(
      (
        await leader.post("/api/churches/esperanca/reports").send({
          targetKind: "prayer",
          targetId: priv.body.id,
          reason: "spam",
        })
      ).status,
    ).toBe(404);
  });
});

describe("blocking and removal", () => {
  it("hides a blocked author's shared prayers only for the person who blocked", async () => {
    const id = await publishedPrayer();
    const leader = await as("leader");
    await leader.post("/api/me/blocks").send({ userId: "member" }).expect(201);
    const ids = (await leader.get("/api/churches/esperanca/prayers")).body.map(
      (p: { id: string }) => p.id,
    );
    expect(ids).not.toContain(id);
    const operator = await as("operator");
    expect(
      (await operator.get("/api/churches/esperanca/prayers")).body.map(
        (p: { id: string }) => p.id,
      ),
    ).toContain(id);
    expect((await leader.get("/api/me/blocks")).body).toEqual([
      { userId: "member", displayName: "Lucas Oliveira" },
    ]);
    await leader.delete("/api/me/blocks/member").expect(200);
    expect(
      (await leader.post("/api/me/blocks").send({ userId: "other" })).status,
    ).toBe(404);
  });
  it("lets an administrator remove a member but keeps the last administrator", async () => {
    const id = await publishedPrayer();
    const admin = await as("admin");
    await admin
      .delete("/api/churches/esperanca/memberships/member")
      .expect(200);
    const member = await as("member");
    expect((await member.get("/api/churches/esperanca/prayers")).status).toBe(
      404,
    );
    const status = app.locals.db
      .prepare("SELECT status FROM prayers WHERE id=?")
      .get(id).status;
    expect(status).toBe("private");
    expect(
      (await admin.delete("/api/churches/esperanca/memberships/admin")).status,
    ).toBe(409);
    expect(
      (await member.delete("/api/churches/esperanca/memberships/leader"))
        .status,
    ).toBe(404);
  });
});
