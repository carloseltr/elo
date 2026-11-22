import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { createApp } from "../server/app";

describe("identity and church boundaries", () => {
  let app: ReturnType<typeof createApp>;
  beforeEach(() => {
    app = createApp({ dbPath: ":memory:", demoMode: true });
  });
  afterEach(() => app.locals.db.close());
  it("keeps visitor worship public but private resources protected", async () => {
    expect((await request(app).get("/api/worship/by-code/ELO123")).status).toBe(
      200,
    );
    expect((await request(app).get("/api/me/notes")).status).toBe(401);
  });
  it("does not let a member become an administrator", async () => {
    const user = request.agent(app);
    await user.post("/api/demo/sessions").send({ profile: "member" });
    expect(
      (
        await user
          .post("/api/churches/esperanca/memberships")
          .send({ userId: "member", roles: ["admin"] })
      ).status,
    ).toBe(403);
  });
  it("hides a second church private administration even from a first church admin", async () => {
    const user = request.agent(app);
    await user.post("/api/demo/sessions").send({ profile: "admin" });
    expect((await user.get("/api/churches/esperanca/memberships")).status).toBe(
      200,
    );
    expect((await user.get("/api/churches/caminho/memberships")).status).toBe(
      404,
    );
  });
  it("pending membership grants no operator privileges", async () => {
    const user = request.agent(app);
    await user.post("/api/demo/sessions").send({ profile: "guest" });
    await user.post("/api/churches/esperanca/membership").send({});
    expect(
      (
        await user
          .post("/api/churches/esperanca/worship")
          .send({ title: "Culto" })
      ).status,
    ).toBe(403);
  });
  it("rejects cross-origin writes and expires logout cookies", async () => {
    expect(
      (
        await request(app)
          .post("/api/demo/sessions")
          .set("Origin", "https://evil.example")
          .send({ profile: "admin" })
      ).status,
    ).toBe(403);
    const user = request.agent(app);
    await user.post("/api/demo/sessions").send({ profile: "member" });
    await user.delete("/api/session");
    expect((await user.get("/api/me/notes")).status).toBe(401);
  });
});
describe("private content and malformed requests", () => {
  it("does not expose church team rosters through generic content routes", async () => {
    const app = createApp({ dbPath: ":memory:", demoMode: true });
    expect((await request(app).get("/api/content/equipe-midia")).status).toBe(
      401,
    );
    app.locals.db.close();
  });
  it("treats malformed JSON as invalid input rather than a server failure", async () => {
    const app = createApp({ dbPath: ":memory:", demoMode: true });
    expect(
      (
        await request(app)
          .post("/api/demo/sessions")
          .set("Content-Type", "application/json")
          .send("{")
      ).status,
    ).toBe(400);
    app.locals.db.close();
  });
});
