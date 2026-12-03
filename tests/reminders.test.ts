import { describe, it, expect } from "vitest";
import { openDb } from "../server/db";
import { sendTrialReminders } from "../server/billing/reminders";
import type { Mail } from "../server/auth/mailer";

const DAY = 86_400_000;
function setup(trialEndsAt: number) {
  const db = openDb(":memory:");
  db.prepare(
    "INSERT INTO users (id,display_name,email,created_at) VALUES ('u1','Ana','ana@x.example','x'),('u2','Bia','bia@x.example','x')",
  ).run();
  db.prepare(
    "INSERT INTO churches (id,data,status,trial_ends_at) VALUES ('c1',?,'trial',?)",
  ).run(JSON.stringify({ id: "c1", name: "Igreja Luz" }), trialEndsAt);
  db.prepare(
    `INSERT INTO memberships VALUES ('u1','c1','approved','["admin"]',0),('u2','c1','approved','[]',0)`,
  ).run();
  return db;
}

describe("trial reminders", () => {
  it("emails only administrators, once per stage", async () => {
    const now = Date.now();
    const db = setup(now + 2 * DAY);
    const out: Mail[] = [];
    const mailer = { send: async (m: Mail) => void out.push(m) };
    expect(await sendTrialReminders(db, mailer, "https://elo.example", now)).toBe(1);
    expect(out[0].to).toBe("ana@x.example");
    expect(out[0].text).toContain("https://elo.example/app/assinatura");
    expect(await sendTrialReminders(db, mailer, null, now)).toBe(0);
    // Depois do fim: lembrete final, uma vez.
    expect(await sendTrialReminders(db, mailer, null, now + 3 * DAY)).toBe(1);
    expect(out[1].subject).toBe("O teste do Elo terminou");
    expect(await sendTrialReminders(db, mailer, null, now + 4 * DAY)).toBe(0);
  });
  it("skips distant trials, long-expired trials and missing mailer", async () => {
    const now = Date.now();
    const out: Mail[] = [];
    const mailer = { send: async (m: Mail) => void out.push(m) };
    expect(await sendTrialReminders(setup(now + 10 * DAY), mailer, null, now)).toBe(0);
    expect(await sendTrialReminders(setup(now - 10 * DAY), mailer, null, now)).toBe(0);
    expect(await sendTrialReminders(setup(now + DAY), null, null, now)).toBe(0);
  });
});
