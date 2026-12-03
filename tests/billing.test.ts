import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { createApp } from "../server/app";
import { loadConfig, ConfigError } from "../server/config";
import type { Mail } from "../server/auth/mailer";
import type { BillingConfig } from "../server/config";
import {
  signPayload,
  verifySignature,
  type StripeGateway,
} from "../server/billing/stripe";
import { statusFromStripe } from "../server/billing/routes";

const SECRET = "whsec_testsecret";
const billing: BillingConfig = {
  secretKey: "sk_test_abc",
  webhookSecret: SECRET,
  plans: [
    {
      id: "essencial",
      name: "Essencial",
      priceId: "price_essencial",
      priceLabel: "R$ 99/mês",
      features: ["Culto ao vivo"],
    },
  ],
};
let app: ReturnType<typeof createApp>, outbox: Mail[], calls: string[];
const bearer = (token: string) => ({ Authorization: "Bearer " + token });
const fakeStripe: StripeGateway = {
  async createCustomer(i) {
    calls.push("customer:" + i.churchId);
    return { id: "cus_1" };
  },
  async createCheckout(i) {
    calls.push(`checkout:${i.customer}:${i.priceId}:${i.successUrl}`);
    return { url: "https://checkout.stripe.com/c/pay/cs_1" };
  },
  async createPortal(i) {
    calls.push("portal:" + i.customer);
    return { url: "https://billing.stripe.com/p/session/1" };
  },
};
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
function webhook(event: object, secret = SECRET) {
  const body = JSON.stringify(event);
  return request(app)
    .post("/api/billing/webhook")
    .set("Content-Type", "application/json")
    .set(
      "Stripe-Signature",
      signPayload(body, secret, Math.floor(Date.now() / 1000)),
    )
    .send(body);
}
beforeEach(() => {
  outbox = [];
  calls = [];
  app = createApp({
    dbPath: ":memory:",
    demoMode: false,
    publicBaseUrl: "https://elo.example",
    billing,
    stripe: fakeStripe,
    mailer: { send: async (m) => void outbox.push(m) },
  });
});
afterEach(() => app.locals.db.close());

async function churchInTrial() {
  const pastor = await account("pastor@igreja.example", "Pr. Ana");
  const r = await request(app)
    .post("/api/churches")
    .set(pastor)
    .send({ name: "Igreja Esperança Viva", city: "Recife, PE" })
    .expect(201);
  return { pastor, id: r.body.church.id as string };
}

describe("billing", () => {
  it("lists public plans without Stripe price ids", async () => {
    const r = await request(app).get("/api/billing/plans").expect(200);
    expect(r.body.enabled).toBe(true);
    expect(r.body.plans[0]).toEqual({
      id: "essencial",
      name: "Essencial",
      priceLabel: "R$ 99/mês",
      features: ["Culto ao vivo"],
    });
  });

  it("only the church administration starts checkout, even with an expired trial", async () => {
    const { pastor, id } = await churchInTrial();
    app.locals.db
      .prepare("UPDATE churches SET trial_ends_at=? WHERE id=?")
      .run(Date.now() - 1000, id);
    const member = await account("membro@igreja.example");
    await request(app)
      .post(`/api/churches/${id}/billing/checkout`)
      .set(member)
      .send({ plan: "essencial" })
      .expect(404);
    await request(app)
      .post(`/api/churches/${id}/billing/checkout`)
      .send({ plan: "essencial" })
      .expect(401);
    await request(app)
      .post(`/api/churches/${id}/billing/checkout`)
      .set(pastor)
      .send({ plan: "outro" })
      .expect(400);
    const r = await request(app)
      .post(`/api/churches/${id}/billing/checkout`)
      .set(pastor)
      .send({ plan: "essencial" })
      .expect(200);
    expect(r.body.url).toMatch(/^https:\/\/checkout\.stripe\.com\//);
    expect(calls[0]).toBe("customer:" + id);
    expect(calls[1]).toContain(
      `checkout:cus_1:price_essencial:https://elo.example/app/assinatura?igreja=${id}`,
    );
  });

  it("webhooks activate, mark past due and cancel the church", async () => {
    const { pastor, id } = await churchInTrial();
    app.locals.db
      .prepare("UPDATE churches SET trial_ends_at=? WHERE id=?")
      .run(Date.now() - 1000, id);
    await request(app)
      .post(`/api/churches/${id}/worship`)
      .set(pastor)
      .send({ title: "Culto" })
      .expect(402);
    await request(app)
      .post(`/api/churches/${id}/billing/checkout`)
      .set(pastor)
      .send({ plan: "essencial" })
      .expect(200);
    await webhook({
      id: "evt_1",
      type: "checkout.session.completed",
      data: {
        object: {
          client_reference_id: id,
          customer: "cus_1",
          subscription: "sub_1",
          payment_status: "paid",
          metadata: { churchId: id, plan: "essencial" },
        },
      },
    }).expect(200);
    const acc = await request(app)
      .get(`/api/churches/${id}/account`)
      .set(pastor);
    expect(acc.body).toMatchObject({
      status: "active",
      plan: "essencial",
      active: true,
    });
    await request(app)
      .post(`/api/churches/${id}/worship`)
      .set(pastor)
      .send({ title: "Culto" })
      .expect(201);
    // Já assinada: novo checkout recusado; portal liberado.
    await request(app)
      .post(`/api/churches/${id}/billing/checkout`)
      .set(pastor)
      .send({ plan: "essencial" })
      .expect(409);
    const portal = await request(app)
      .post(`/api/churches/${id}/billing/portal`)
      .set(pastor)
      .expect(200);
    expect(portal.body.url).toMatch(/^https:\/\/billing\.stripe\.com\//);

    const sub = (eventId: string, type: string, status: string) =>
      webhook({
        id: eventId,
        type,
        data: {
          object: {
            id: "sub_1",
            customer: "cus_1",
            status,
            metadata: {},
            items: { data: [{ price: { id: "price_essencial" } }] },
          },
        },
      }).expect(200);
    await sub("evt_2", "customer.subscription.updated", "past_due");
    expect(
      (await request(app).get(`/api/churches/${id}/account`).set(pastor)).body
        .status,
    ).toBe("past_due");
    await sub("evt_3", "customer.subscription.deleted", "canceled");
    const after = (
      await request(app).get(`/api/churches/${id}/account`).set(pastor)
    ).body;
    expect(after).toMatchObject({ status: "canceled", active: false });
    // Evento repetido não é reaplicado.
    await sub("evt_2", "customer.subscription.updated", "past_due");
    expect(
      (await request(app).get(`/api/churches/${id}/account`).set(pastor)).body
        .status,
    ).toBe("canceled");
  });

  it("rejects webhooks with a wrong or missing signature", async () => {
    const { id } = await churchInTrial();
    const event = {
      id: "evt_x",
      type: "checkout.session.completed",
      data: {
        object: { client_reference_id: id, payment_status: "paid" },
      },
    };
    await webhook(event, "whsec_outro").expect(400);
    await request(app)
      .post("/api/billing/webhook")
      .set("Content-Type", "application/json")
      .send(JSON.stringify(event))
      .expect(400);
    const status = app.locals.db
      .prepare("SELECT status FROM churches WHERE id=?")
      .get(id) as { status: string };
    expect(status.status).toBe("trial");
  });

  it("verifies signatures with replay tolerance", () => {
    const now = Date.now();
    const t = Math.floor(now / 1000);
    const header = signPayload("{}", SECRET, t);
    expect(verifySignature("{}", header, SECRET, now)).toBe(true);
    expect(verifySignature("{ }", header, SECRET, now)).toBe(false);
    expect(verifySignature("{}", header, SECRET, now + 600_000)).toBe(false);
    expect(statusFromStripe("trialing")).toBe("active");
    expect(statusFromStripe("unpaid")).toBe("suspended");
    expect(statusFromStripe("incomplete")).toBeNull();
  });

  it("is disabled without configuration", async () => {
    const plain = createApp({ dbPath: ":memory:", demoMode: true });
    const r = await request(plain).get("/api/billing/plans").expect(200);
    expect(r.body).toEqual({ enabled: false, plans: [] });
    await request(plain)
      .post("/api/billing/webhook")
      .set("Content-Type", "application/json")
      .send("{}")
      .expect(404);
    plain.locals.db.close();
  });
});

describe("billing configuration", () => {
  const plans = JSON.stringify(billing.plans);
  it("requires complete Stripe settings and live keys in production", () => {
    expect(() => loadConfig({ STRIPE_SECRET_KEY: "sk_test_abc" })).toThrow(
      ConfigError,
    );
    const ok = loadConfig({
      STRIPE_SECRET_KEY: "sk_test_abc",
      STRIPE_WEBHOOK_SECRET: SECRET,
      BILLING_PLANS: plans,
      PUBLIC_BASE_URL: "https://elo.example",
    });
    expect(ok.billing?.plans[0].id).toBe("essencial");
    expect(() =>
      loadConfig({
        STRIPE_SECRET_KEY: "sk_test_abc",
        STRIPE_WEBHOOK_SECRET: SECRET,
        BILLING_PLANS: "[{}]",
        PUBLIC_BASE_URL: "https://elo.example",
      }),
    ).toThrow(/BILLING_PLANS/);
    try {
      loadConfig({
        ELO_ENV: "production",
        STRIPE_SECRET_KEY: "sk_test_abc",
        STRIPE_WEBHOOK_SECRET: SECRET,
        BILLING_PLANS: plans,
        PUBLIC_BASE_URL: "https://elo.example",
      });
    } catch (e) {
      expect((e as ConfigError).problems).toContain(
        "Produção não aceita chave de teste do Stripe.",
      );
    }
  });
});

describe("sales site", () => {
  const site = () =>
    createApp({
      dbPath: ":memory:",
      demoMode: false,
      serveWeb: false,
      servePanel: true,
      billing,
      publicBaseUrl: "https://elo.example",
      platformAdmins: ["plataforma@elo.example"],
      mailer: { send: async (m) => void outbox.push(m) },
    });
  it("shows plans and stores leads only for the platform team", async () => {
    app.locals.db.close();
    app = site();
    const home = await request(app).get("/").expect(200);
    expect(home.text).toContain("R$ 99/mês");
    expect(home.text).toContain('href="/app/cadastrar-igreja"');
    expect(home.headers["content-security-policy"]).toContain(
      "form-action 'self'",
    );
    await request(app)
      .post("/contato")
      .type("form")
      .send({ name: "Ana", email: "ana@x.example", church: "Igreja", city: "BH" })
      .expect(400); // sem consentimento
    const ok = await request(app)
      .post("/contato")
      .type("form")
      .send({
        name: "Ana",
        email: "ana@x.example",
        church: "Igreja Luz",
        city: "BH",
        consent: "1",
      })
      .expect(200);
    expect(ok.text).toContain("Recebemos seu contato");
    // Robô (campo isca) é ignorado.
    await request(app)
      .post("/contato")
      .type("form")
      .send({ name: "Bot", email: "b@x.example", church: "X", city: "Y", consent: "1", website: "spam" })
      .expect(303);
    const someone = await account("qualquer@x.example");
    await request(app).get("/api/platform/leads").set(someone).expect(404);
    const staff = await account("plataforma@elo.example");
    const leads = await request(app)
      .get("/api/platform/leads")
      .set(staff)
      .expect(200);
    expect(leads.body).toHaveLength(1);
    expect(leads.body[0]).toMatchObject({ church: "Igreja Luz", handled: false });
    await request(app)
      .patch("/api/platform/leads/" + leads.body[0].id)
      .set(staff)
      .send({ handled: true })
      .expect(200);
  });
});
