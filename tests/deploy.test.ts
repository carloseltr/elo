import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../server/app";
import { loadConfig } from "../server/config";

const FP = Array.from({ length: 32 }, () => "AB").join(":");

describe("app link association", () => {
  it("is absent until the store identities are configured", async () => {
    const app = createApp({ dbPath: ":memory:", demoMode: false });
    expect(
      (await request(app).get("/.well-known/apple-app-site-association"))
        .status,
    ).toBe(404);
    expect(
      (await request(app).get("/.well-known/assetlinks.json")).status,
    ).toBe(404);
    app.locals.db.close();
  });
  it("publishes iOS and Android associations for worship links", async () => {
    const config = loadConfig({
      APPLE_APP_IDS: "ABCDE12345.app.elo.igreja",
      ANDROID_PACKAGE: "app.elo.igreja",
      ANDROID_SHA256_CERT_FINGERPRINTS: FP,
    });
    const app = createApp({ ...config, dbPath: ":memory:" });
    const apple = await request(app).get(
      "/.well-known/apple-app-site-association",
    );
    expect(apple.headers["content-type"]).toMatch(/application\/json/);
    expect(JSON.parse(apple.text).applinks.details[0].appIDs).toEqual([
      "ABCDE12345.app.elo.igreja",
    ]);
    const android = await request(app).get("/.well-known/assetlinks.json");
    expect(android.body[0].target.sha256_cert_fingerprints).toEqual([FP]);
    app.locals.db.close();
  });
  it("rejects malformed store identities", () => {
    expect(() => loadConfig({ APPLE_APP_IDS: "app.elo.igreja" })).toThrow();
    expect(() =>
      loadConfig({ ANDROID_SHA256_CERT_FINGERPRINTS: "abc" }),
    ).toThrow();
    expect(() => loadConfig({ APP_STORE_URL: "http://x" })).toThrow();
  });
});

describe("API-only landing", () => {
  const app = () =>
    createApp({ dbPath: ":memory:", demoMode: false, serveWeb: false });
  it("explains how to join a worship without serving the web app", async () => {
    const a = app();
    const r = await request(a).get("/culto/abc123");
    expect(r.status).toBe(200);
    expect(r.text).toContain("ABC123");
    expect(r.text).not.toContain("<script");
    expect(r.headers["content-security-policy"]).toMatch(/default-src 'none'/);
    expect((await request(a).get("/culto/%3Cscript%3E")).status).toBe(404);
    a.locals.db.close();
  });
  it("publishes the privacy policy, flagged as draft until approved", async () => {
    const a = createApp({
      dbPath: ":memory:",
      demoMode: false,
      serveWeb: false,
      supportEmail: "suporte@elo.example",
    });
    const r = await request(a).get("/privacidade");
    expect(r.status).toBe(200);
    expect(r.text).toContain("suporte@elo.example");
    expect(r.text).toContain("Rascunho em revisão");
    expect(r.text).toContain("[a definir:");
    a.locals.db.close();
  });
});
