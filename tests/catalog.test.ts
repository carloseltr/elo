import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../server/app";
describe("catalog integrity", () => {
  it("finds references without accents and marks unavailable full hymn text", async () => {
    const app = createApp({ dbPath: ":memory:", demoMode: true });
    const r = await request(app).get("/api/library/search?q=joao");
    expect(r.status).toBe(200);
    expect(
      r.body.some((i: { reference: string }) => i.reference === "João 15:5"),
    ).toBe(true);
    const verse = await request(app).get("/api/library/items/joao-15-5");
    expect(verse.body.text).toContain("vós sois os ramos");
    const hymn = await request(app).get("/api/library/items/harpa-1");
    expect(hymn.body.text).toBeNull();
    expect(hymn.body.licenseStatus).toBe("reference_only");
    expect(
      (await request(app).get("/api/library/items/nonexistent")).status,
    ).toBe(404);
    app.locals.db.close();
  });
});
