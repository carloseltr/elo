import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { createHash } from "node:crypto";
import { createApp } from "../server/app";
import { hashToken } from "../server/auth/session";
import { createChurchWithInvite } from "../server/platform";
import type { Mail } from "../server/auth/mailer";

let app: ReturnType<typeof createApp>, outbox: Mail[];
const code = (to: string) =>
  /(\d{6})/.exec(outbox.filter((m) => m.to === to).at(-1)!.text)![1];
const NATIVE = "capacitor://localhost";

async function signIn(email: string, client: "web" | "native" = "native") {
  await request(app).post("/api/auth/email/start").send({ email }).expect(202);
  const r = await request(app)
    .post("/api/auth/email/verify")
    .send({ email, code: code(email.toLowerCase()), client });
  return r;
}
const bearer = (token: string) => ({ Authorization: "Bearer " + token });

beforeEach(() => {
  outbox = [];
  app = createApp({
    dbPath: ":memory:",
    demoMode: true,
    mailer: { send: async (m) => void outbox.push(m) },
  });
});
afterEach(() => app.locals.db.close());

describe("email sign-in", () => {
  it("creates an account, issues a bearer token and stores only its hash", async () => {
    const r = await signIn("Nova@Exemplo.org");
    expect(r.status).toBe(200);
    expect(r.body.needsProfile).toBe(true);
    expect(r.headers["set-cookie"]).toBeUndefined();
    const rows = app.locals.db.prepare("SELECT token FROM auth_sessions").all();
    expect(rows.map((x: { token: string }) => x.token)).toEqual([
      hashToken(r.body.token),
    ]);
    const me = await request(app).get("/api/me").set(bearer(r.body.token));
    expect(me.body.user.email).toBe("nova@exemplo.org");
    expect(me.body.auth.email).toBe(true);
    await request(app)
      .patch("/api/me")
      .set(bearer(r.body.token))
      .send({ displayName: "Maria" })
      .expect(200);
    // Novo acesso (sem esperar o limite de envio): código gravado diretamente.
    const again = "123456";
    app.locals.db
      .prepare("INSERT OR REPLACE INTO email_codes VALUES (?,?,?,0)")
      .run(
        "nova@exemplo.org",
        createHash("sha256")
          .update("nova@exemplo.org:" + again)
          .digest("hex"),
        Date.now() + 60_000,
      );
    const second = await request(app)
      .post("/api/auth/email/verify")
      .send({ email: "nova@exemplo.org", code: again, client: "native" });
    expect(second.body.needsProfile).toBe(false);
  });
  it("uses an httpOnly cookie for the same-origin web client", async () => {
    const r = await signIn("web@exemplo.org", "web");
    expect(r.body.token).toBeUndefined();
    expect(String(r.headers["set-cookie"])).toMatch(/elo_session=.*HttpOnly/);
  });
  it("rejects wrong, reused and expired codes and locks after repeated failures", async () => {
    const email = "a@exemplo.org";
    await request(app).post("/api/auth/email/start").send({ email });
    const right = code(email),
      wrong = right === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++)
      expect(
        (
          await request(app)
            .post("/api/auth/email/verify")
            .send({ email, code: wrong })
        ).status,
      ).toBe(400);
    const locked = await request(app)
      .post("/api/auth/email/verify")
      .send({ email, code: right });
    expect(locked.status).toBe(429);
    // Depois do bloqueio, nem o código correto funciona.
    expect(
      (
        await request(app)
          .post("/api/auth/email/verify")
          .send({ email, code: right })
      ).status,
    ).toBe(400);
    app.locals.db
      .prepare("INSERT INTO email_codes VALUES (?,?,?,0)")
      .run("b@exemplo.org", "00", Date.now() - 1);
    expect(
      (
        await request(app)
          .post("/api/auth/email/verify")
          .send({ email: "b@exemplo.org", code: "123456" })
      ).status,
    ).toBe(400);
  });
  it("does not reuse a consumed code", async () => {
    const email = "c@exemplo.org";
    await request(app).post("/api/auth/email/start").send({ email });
    const c = code(email);
    await request(app)
      .post("/api/auth/email/verify")
      .send({ email, code: c })
      .expect(200);
    expect(
      (
        await request(app)
          .post("/api/auth/email/verify")
          .send({ email, code: c })
      ).status,
    ).toBe(400);
  });
  it("limits code requests per address", async () => {
    const email = "d@exemplo.org";
    await request(app)
      .post("/api/auth/email/start")
      .send({ email })
      .expect(202);
    expect(
      (await request(app).post("/api/auth/email/start").send({ email })).status,
    ).toBe(429);
    expect(outbox).toHaveLength(1);
  });
  it("is unavailable without a mail transport", async () => {
    const plain = createApp({ dbPath: ":memory:", demoMode: false });
    expect(
      (
        await request(plain)
          .post("/api/auth/email/start")
          .send({ email: "x@y.org" })
      ).status,
    ).toBe(503);
    expect((await request(plain).get("/api/me")).body.auth.email).toBe(false);
    plain.locals.db.close();
  });
  it("revokes a bearer session on logout", async () => {
    const { token } = (await signIn("e@exemplo.org")).body;
    await request(app).delete("/api/session").set(bearer(token)).expect(200);
    expect(
      (await request(app).get("/api/me").set(bearer(token))).body.user,
    ).toBeNull();
  });
});

describe("cross-origin transport", () => {
  it("answers preflight only for listed app origins, without credentials", async () => {
    const ok = await request(app)
      .options("/api/me/notes")
      .set("Origin", NATIVE)
      .set("Access-Control-Request-Headers", "authorization,content-type");
    expect(ok.status).toBe(204);
    expect(ok.headers["access-control-allow-origin"]).toBe(NATIVE);
    expect(ok.headers["access-control-allow-headers"]).toMatch(/Authorization/);
    expect(ok.headers["access-control-allow-credentials"]).toBeUndefined();
    const bad = await request(app)
      .options("/api/me")
      .set("Origin", "https://evil.example");
    expect(bad.status).toBe(403);
    expect(bad.headers["access-control-allow-origin"]).toBeUndefined();
  });
  it("accepts app writes with a bearer token and rejects unknown origins", async () => {
    const { token } = (await signIn("f@exemplo.org")).body;
    const ok = await request(app)
      .patch("/api/me")
      .set("Origin", NATIVE)
      .set(bearer(token))
      .send({ displayName: "Fernanda" });
    expect(ok.status).toBe(200);
    expect(
      (
        await request(app)
          .patch("/api/me")
          .set("Origin", "https://evil.example")
          .set(bearer(token))
          .send({ displayName: "X" })
      ).status,
    ).toBe(403);
  });
  it("ignores the web cookie on cross-origin requests", async () => {
    const agent = request.agent(app);
    await agent
      .post("/api/demo/sessions")
      .send({ profile: "member" })
      .expect(200);
    expect((await agent.get("/api/me")).body.user.id).toBe("member");
    expect(
      (await agent.get("/api/me").set("Origin", NATIVE)).body.user,
    ).toBeNull();
  });
  it("serves the public worship stream to app origins", async () => {
    const r = await request(app)
      .get("/api/worship/by-code/ELO123")
      .set("Origin", NATIVE);
    expect(r.status).toBe(200);
    expect(r.headers["access-control-allow-origin"]).toBe(NATIVE);
  });
});

describe("church leadership and account lifecycle", () => {
  it("grants the first leadership through a platform invite", async () => {
    const db = app.locals.db;
    createChurchWithInvite(db, {
      id: "nova-vida",
      name: "Igreja Nova Vida",
      city: "Recife, PE",
      adminEmail: "Pastora@NovaVida.org",
    });
    const { token } = (await signIn("pastora@novavida.org")).body;
    const me = await request(app).get("/api/me").set(bearer(token));
    expect(me.body.memberships).toEqual([
      expect.objectContaining({
        churchId: "nova-vida",
        status: "approved",
        roles: expect.arrayContaining(["admin", "operator"]),
      }),
    ]);
    // A liderança da nova igreja não alcança outra igreja.
    expect(
      (
        await request(app)
          .get("/api/churches/esperanca/memberships")
          .set(bearer(token))
      ).status,
    ).toBe(404);
    expect(() =>
      createChurchWithInvite(db, {
        id: "nova-vida",
        name: "Outra",
        city: "X, Y",
        adminEmail: "a@b.org",
      }),
    ).toThrow();
  });
  it("a new account has no church privileges until approved", async () => {
    const { token } = (await signIn("g@exemplo.org")).body;
    await request(app)
      .post("/api/churches/esperanca/membership")
      .set(bearer(token))
      .expect(201);
    expect(
      (
        await request(app)
          .post("/api/churches/esperanca/worship")
          .set(bearer(token))
          .send({ title: "Culto" })
      ).status,
    ).toBe(403);
  });
  it("deletes the account and its private data", async () => {
    const { token } = (await signIn("h@exemplo.org")).body;
    const auth = bearer(token);
    await request(app)
      .patch("/api/me")
      .set(auth)
      .send({ displayName: "Helena" });
    const me = (await request(app).get("/api/me").set(auth)).body.user;
    const db = app.locals.db;
    db.prepare(
      "INSERT INTO memberships VALUES (?,?,'approved','[\"member\"]',0)",
    ).run(me.id, "esperanca");
    await request(app)
      .post("/api/me/notes")
      .set(auth)
      .send({ title: "Nota", body: "Privada" });
    expect(
      (await request(app).delete("/api/me").set(auth).send({})).status,
    ).toBe(400);
    await request(app)
      .delete("/api/me")
      .set(auth)
      .send({ confirm: true })
      .expect(200);
    for (const table of [
      "users",
      "personal",
      "memberships",
      "auth_sessions",
      "prayers",
    ])
      expect(
        db
          .prepare(
            `SELECT COUNT(*) AS n FROM ${table} WHERE ${table === "users" ? "id" : "user_id"}=?`,
          )
          .get(me.id).n,
      ).toBe(0);
    expect((await request(app).get("/api/me").set(auth)).body.user).toBeNull();
  });
});

describe("store review account", () => {
  it("signs in the configured reviewer with a fixed code, without sending email, under the same limits", async () => {
    const box: Mail[] = [];
    const review = createApp({
      dbPath: ":memory:",
      demoMode: false,
      mailer: { send: async (m) => void box.push(m) },
      reviewLogin: { email: "revisao@elo.example", code: "482915" },
    });
    const email = "Revisao@Elo.example";
    await request(review)
      .post("/api/auth/email/start")
      .send({ email })
      .expect(202);
    expect(box).toHaveLength(0);
    for (let i = 0; i < 5; i++)
      await request(review)
        .post("/api/auth/email/verify")
        .send({ email, code: "111111" })
        .expect(400);
    expect(
      (
        await request(review)
          .post("/api/auth/email/verify")
          .send({ email, code: "482915" })
      ).status,
    ).toBe(429);
    review.locals.db.close();
  });
  it("rejects weak reviewer codes", async () => {
    const { loadConfig } = await import("../server/config");
    for (const code of ["123456", "000000", "12345", "987654"])
      expect(() =>
        loadConfig({
          REVIEW_LOGIN_EMAIL: "r@elo.example",
          REVIEW_LOGIN_CODE: code,
        }),
      ).toThrow();
    expect(
      loadConfig({
        REVIEW_LOGIN_EMAIL: "R@elo.example",
        REVIEW_LOGIN_CODE: "482915",
      }).reviewLogin,
    ).toEqual({ email: "r@elo.example", code: "482915" });
  });
  it("lets the reviewer in with the right code", async () => {
    const review = createApp({
      dbPath: ":memory:",
      demoMode: false,
      mailer: { send: async () => {} },
      reviewLogin: { email: "revisao@elo.example", code: "482915" },
    });
    await request(review)
      .post("/api/auth/email/start")
      .send({ email: "revisao@elo.example" })
      .expect(202);
    const r = await request(review)
      .post("/api/auth/email/verify")
      .send({ email: "revisao@elo.example", code: "482915", client: "native" });
    expect(r.status).toBe(200);
    expect(r.body.token).toBeTruthy();
    review.locals.db.close();
  });
});
