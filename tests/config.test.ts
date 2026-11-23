import { describe, it, expect } from "vitest";
import request from "supertest";
import { loadConfig, ConfigError } from "../server/config";
import { createApp } from "../server/app";

const production = {
  ELO_ENV: "production",
  PUBLIC_BASE_URL: "https://api.elo.example",
  MAIL_TRANSPORT: "smtp",
  SMTP_URL: "smtps://user:pass@smtp.example:465",
  MAIL_FROM: "Elo <acesso@elo.example>",
  DB_PATH: "/data/elo.sqlite",
  SUPPORT_EMAIL: "suporte@elo.example",
};
const problems = (env: Record<string, string>) => {
  try {
    loadConfig(env);
    return [];
  } catch (e) {
    return (e as ConfigError).problems;
  }
};

describe("environment separation", () => {
  it("keeps demo profiles off unless explicitly enabled", () => {
    expect(loadConfig({}).demoMode).toBe(false);
    expect(loadConfig({ DEMO_MODE: "1" }).demoMode).toBe(false);
    expect(loadConfig({ DEMO_MODE: "true" }).demoMode).toBe(true);
  });
  it("accepts a complete production configuration and serves API only", () => {
    const c = loadConfig(production);
    expect(c.env).toBe("production");
    expect(c.serveWeb).toBe(false);
    expect(c.host).toBe("0.0.0.0");
    expect(c.allowedOrigins).toContain("capacitor://localhost");
  });
  it("refuses demo profiles in production", () => {
    expect(problems({ ...production, DEMO_MODE: "true" })[0]).toMatch(
      /DEMO_MODE/,
    );
  });
  it("refuses incomplete production configuration", () => {
    const found = problems({ ELO_ENV: "production" });
    expect(found.join(" ")).toMatch(/PUBLIC_BASE_URL/);
    expect(found.join(" ")).toMatch(/MAIL_TRANSPORT=smtp/);
    expect(found.join(" ")).toMatch(/DB_PATH/);
    expect(found.join(" ")).toMatch(/SUPPORT_EMAIL/);
    expect(
      problems({ ...production, PUBLIC_BASE_URL: "http://api.elo.example" }),
    ).toHaveLength(1);
    expect(problems({ ...production, MAIL_TRANSPORT: "log" })).toHaveLength(1);
    expect(
      problems({ ...production, ALLOWED_ORIGINS: "http://elo.example" }),
    ).toHaveLength(1);
  });
  it("rejects malformed origins in any environment", () => {
    expect(problems({ ALLOWED_ORIGINS: "elo.example/path" })).toHaveLength(1);
  });
  it("exposes no demo session endpoint when demo mode is off", async () => {
    const app = createApp({ dbPath: ":memory:", demoMode: false });
    expect(
      (await request(app).post("/api/demo/sessions").send({ profile: "admin" }))
        .status,
    ).toBe(404);
    expect((await request(app).get("/api/churches")).body).toEqual([]);
    app.locals.db.close();
  });
});
