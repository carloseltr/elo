import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { createApp } from "../server/app";
import type { Mail } from "../server/auth/mailer";

let app: ReturnType<typeof createApp>, outbox: Mail[];
const bearer = (token: string) => ({ Authorization: "Bearer " + token });
async function account(email: string, name = "Pessoa") {
  await request(app).post("/api/auth/email/start").send({ email }).expect(202);
  const code = /(\d{6})/.exec(
    outbox.filter((m) => m.to === email).at(-1)!.text,
  )![1];
  const { token } = (
    await request(app)
      .post("/api/auth/email/verify")
      .send({ email, code, client: "native" })
  ).body;
  await request(app)
    .patch("/api/me")
    .set(bearer(token))
    .send({ displayName: name })
    .expect(200);
  return bearer(token);
}
beforeEach(() => {
  outbox = [];
  app = createApp({
    dbPath: ":memory:",
    demoMode: true,
    trialDays: 14,
    platformAdmins: ["plataforma@elo.example"],
    mailer: { send: async (m) => void outbox.push(m) },
  });
});
afterEach(() => app.locals.db.close());

describe("self-service church signup", () => {
  it("creates a private church in trial with the creator as administrator", async () => {
    const pastor = await account("pastor@igreja.example", "Pr. João");
    const r = await request(app)
      .post("/api/churches")
      .set(pastor)
      .send({ name: "Igreja Batista Ágape", city: "Belo Horizonte, MG" });
    expect(r.status).toBe(201);
    expect(r.body.church.id).toBe("igreja-batista-agape");
    expect(r.body.account.status).toBe("trial");
    expect(r.body.account.active).toBe(true);
    const id = r.body.church.id;
    // Pode conduzir o culto durante o teste.
    await request(app)
      .post(`/api/churches/${id}/worship`)
      .set(pastor)
      .send({ title: "Culto de domingo" })
      .expect(201);
    // Igreja nova não aparece no diretório público, só para quem participa.
    const visitor = (await request(app).get("/api/churches")).body.map(
      (c: { id: string }) => c.id,
    );
    expect(visitor).not.toContain(id);
    expect(visitor).toContain("esperanca");
    const mine = (await request(app).get("/api/churches").set(pastor)).body.map(
      (c: { id: string }) => c.id,
    );
    expect(mine).toContain(id);
    // Nome repetido gera outro identificador.
    const again = await request(app)
      .post("/api/churches")
      .set(pastor)
      .send({ name: "Igreja Batista Ágape", city: "Contagem, MG" });
    expect(again.body.church.id).not.toBe(id);
    expect(
      (
        await request(app)
          .post("/api/churches")
          .set(pastor)
          .send({ name: "Terceira Igreja", city: "Betim, MG" })
      ).status,
    ).toBe(409);
  });
  it("requires an account with a name", async () => {
    expect(
      (
        await request(app)
          .post("/api/churches")
          .send({ name: "Igreja X", city: "Y, Z" })
      ).status,
    ).toBe(401);
  });
  it("blocks leadership actions after the trial while members keep reading", async () => {
    const pastor = await account("p2@igreja.example");
    const { id } = (
      await request(app)
        .post("/api/churches")
        .set(pastor)
        .send({ name: "Comunidade Vida", city: "Natal, RN" })
    ).body.church;
    app.locals.db
      .prepare("UPDATE churches SET trial_ends_at=? WHERE id=?")
      .run(Date.now() - 1, id);
    const blocked = await request(app)
      .post(`/api/churches/${id}/worship`)
      .set(pastor)
      .send({ title: "Culto" });
    expect(blocked.status).toBe(402);
    expect(blocked.body.error.code).toBe("SUBSCRIPTION_INACTIVE");
    expect(
      (await request(app).get(`/api/churches/${id}/account`).set(pastor)).body,
    ).toMatchObject({ status: "trial", active: false });
    expect(
      (await request(app).get(`/api/churches/${id}/announcements`).set(pastor))
        .status,
    ).toBe(200);
  });
});

describe("member invitations", () => {
  it("lets members join with an invite, approved automatically when chosen", async () => {
    const admin = request.agent(app);
    await admin.post("/api/demo/sessions").send({ profile: "admin" });
    const { code } = (
      await admin
        .post("/api/churches/esperanca/invites")
        .send({ autoApprove: true, maxUses: 1 })
    ).body;
    expect(code).toMatch(/^[A-Z2-9]{8}$/);
    const preview = await request(app).get(
      "/api/invites/" + code.toLowerCase(),
    );
    expect(preview.body.church.name).toBe("Comunidade Esperança");
    const maria = await account("maria@exemplo.org", "Maria");
    const joined = await request(app)
      .post(`/api/invites/${code}/accept`)
      .set(maria);
    expect(joined.body.membership.status).toBe("approved");
    // Limite de usos atingido.
    const ana = await account("ana2@exemplo.org", "Ana");
    expect(
      (await request(app).post(`/api/invites/${code}/accept`).set(ana)).status,
    ).toBe(404);
  });
  it("creates pending memberships by default and honors revocation", async () => {
    const admin = request.agent(app);
    await admin.post("/api/demo/sessions").send({ profile: "admin" });
    const { code } = (
      await admin.post("/api/churches/esperanca/invites").send({})
    ).body;
    const joao = await account("joao@exemplo.org", "João");
    expect(
      (await request(app).post(`/api/invites/${code}/accept`).set(joao)).body
        .membership.status,
    ).toBe("pending");
    await admin.delete("/api/churches/esperanca/invites/" + code).expect(200);
    expect((await request(app).get("/api/invites/" + code)).status).toBe(404);
  });
  it("keeps invite management inside the church administration", async () => {
    const member = request.agent(app);
    await member.post("/api/demo/sessions").send({ profile: "member" });
    expect(
      (await member.post("/api/churches/esperanca/invites").send({})).status,
    ).toBe(403);
    const other = request.agent(app);
    await other.post("/api/demo/sessions").send({ profile: "other" });
    expect((await other.get("/api/churches/esperanca/invites")).status).toBe(
      404,
    );
  });
});

describe("platform console", () => {
  it("is visible only to platform administrators and exposes only account metadata", async () => {
    const plain = await account("alguem@exemplo.org");
    expect(
      (await request(app).get("/api/platform/churches").set(plain)).status,
    ).toBe(404);
    const platform = await account("plataforma@elo.example", "Equipe Elo");
    const list = (
      await request(app).get("/api/platform/churches").set(platform)
    ).body;
    const esperanca = list.find((c: { id: string }) => c.id === "esperanca");
    expect(esperanca).toMatchObject({ members: 4, listed: true });
    expect(JSON.stringify(list)).not.toMatch(/Lucas|oração|prayer/i);
    await request(app)
      .patch("/api/platform/churches/esperanca")
      .set(platform)
      .send({ status: "suspended" })
      .expect(200);
    const admin = request.agent(app);
    await admin.post("/api/demo/sessions").send({ profile: "admin" });
    expect(
      (await admin.post("/api/churches/esperanca/invites").send({})).status,
    ).toBe(402);
    // A plataforma não ganha acesso à administração da igreja.
    expect(
      (
        await request(app)
          .get("/api/churches/esperanca/memberships")
          .set(platform)
      ).status,
    ).toBe(404);
  });
});
