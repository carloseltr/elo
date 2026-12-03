import express, { Router, type Request } from "express";
import { z } from "zod";
import type { DB } from "../db";
import type { BillingConfig } from "../config";
import { getIdentity } from "../auth/session";
import {
  HttpError,
  getMembership,
  requireIdentity,
} from "../auth/authorization";
import { readAccount, type ChurchStatus } from "../church/accounts";
import { stripeGateway, verifySignature, type StripeGateway } from "./stripe";

export type BillingOptions = {
  config: BillingConfig | null;
  publicBaseUrl: string | null;
  gateway?: StripeGateway;
};

/** Situação do Elo a partir da situação da assinatura no Stripe. */
export function statusFromStripe(status: string): ChurchStatus | null {
  switch (status) {
    case "active":
    case "trialing":
      return "active";
    case "past_due":
      return "past_due";
    case "unpaid":
    case "paused":
      return "suspended";
    case "canceled":
    case "incomplete_expired":
      return "canceled";
    default:
      return null; // "incomplete": aguarda o primeiro pagamento.
  }
}

const publicPlans = (config: BillingConfig | null) =>
  (config?.plans ?? []).map(({ id, name, priceLabel, features }) => ({
    id,
    name,
    priceLabel,
    features,
  }));

/** Planos públicos, checkout e portal (somente a administração da igreja). */
export function billingRoutes(db: DB, options: BillingOptions) {
  const r = Router();
  const gateway =
    options.gateway ??
    (options.config ? stripeGateway(options.config.secretKey) : null);

  r.get("/billing/plans", (_q, s) =>
    s.json({ enabled: !!gateway, plans: publicPlans(options.config) }),
  );

  const requireAdmin = (q: Request) => {
    const user = requireIdentity(getIdentity(db, q));
    const church = String(q.params.churchId);
    const m = getMembership(db, user.id, church);
    // Sem exigir igreja ativa: assinar é justamente como se regulariza.
    if (!m || m.status !== "approved" || !m.roles.includes("admin"))
      throw new HttpError(404, "Igreja não encontrada.");
    if (!gateway || !options.publicBaseUrl)
      throw new HttpError(
        503,
        "A assinatura ainda não está disponível neste servidor.",
        "BILLING_DISABLED",
      );
    return { user, church };
  };
  const row = (church: string) =>
    db
      .prepare(
        "SELECT data,stripe_customer_id,stripe_subscription_id,status FROM churches WHERE id=?",
      )
      .get(church) as {
      data: string;
      stripe_customer_id: string | null;
      stripe_subscription_id: string | null;
      status: ChurchStatus;
    };
  const panelUrl = (church: string, result: string) =>
    `${options.publicBaseUrl}/app/assinatura?igreja=${encodeURIComponent(church)}&resultado=${result}`;

  r.post("/churches/:churchId/billing/checkout", async (q, s) => {
    const { user, church } = requireAdmin(q);
    const { plan } = z.object({ plan: z.string().max(30) }).parse(q.body);
    const chosen = options.config!.plans.find((p) => p.id === plan);
    if (!chosen) throw new HttpError(400, "Plano inválido.");
    const current = row(church);
    if (current.stripe_subscription_id && current.status !== "canceled")
      throw new HttpError(
        409,
        "Esta igreja já tem assinatura. Use “Gerenciar assinatura”.",
        "ALREADY_SUBSCRIBED",
      );
    let customer = current.stripe_customer_id;
    if (!customer) {
      customer = (
        await gateway!.createCustomer({
          email: user.email || "",
          name: JSON.parse(current.data).name,
          churchId: church,
        })
      ).id;
      db.prepare("UPDATE churches SET stripe_customer_id=? WHERE id=?").run(
        customer,
        church,
      );
    }
    const session = await gateway!.createCheckout({
      customer,
      priceId: chosen.priceId,
      churchId: church,
      plan: chosen.id,
      successUrl: panelUrl(church, "sucesso"),
      cancelUrl: panelUrl(church, "cancelado"),
    });
    s.json({ url: session.url });
  });

  r.post("/churches/:churchId/billing/portal", async (q, s) => {
    const { church } = requireAdmin(q);
    const customer = row(church).stripe_customer_id;
    if (!customer)
      throw new HttpError(409, "Esta igreja ainda não tem assinatura.");
    const portal = await gateway!.createPortal({
      customer,
      returnUrl: panelUrl(church, "portal"),
    });
    s.json({ url: portal.url });
  });

  r.get("/churches/:churchId/billing", (q, s) => {
    const user = requireIdentity(getIdentity(db, q));
    const church = String(q.params.churchId);
    const m = getMembership(db, user.id, church);
    if (!m || m.status !== "approved" || !m.roles.includes("admin"))
      throw new HttpError(404, "Igreja não encontrada.");
    const current = row(church);
    s.json({
      enabled: !!gateway && !!options.publicBaseUrl,
      account: readAccount(db, church),
      subscribed:
        !!current.stripe_subscription_id && current.status !== "canceled",
      hasCustomer: !!current.stripe_customer_id,
      plans: publicPlans(options.config),
    });
  });
  return r;
}

type StripeEvent = {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
};

/**
 * Webhook do Stripe: precisa do corpo bruto para conferir a assinatura.
 * Registrado antes do analisador JSON e da checagem de origem.
 */
export function billingWebhook(db: DB, config: BillingConfig | null) {
  const r = Router();
  r.post(
    "/api/billing/webhook",
    express.raw({ type: "application/json", limit: "256kb" }),
    (q, s) => {
      if (!config) throw new HttpError(404, "Recurso não encontrado.");
      const payload = Buffer.isBuffer(q.body) ? q.body.toString("utf8") : "";
      if (
        !verifySignature(
          payload,
          q.header("stripe-signature"),
          config.webhookSecret,
        )
      )
        throw new HttpError(400, "Assinatura do webhook inválida.");
      const event = JSON.parse(payload) as StripeEvent;
      // Idempotência: o Stripe pode reenviar o mesmo evento.
      const fresh = db
        .prepare(
          "INSERT OR IGNORE INTO billing_events (id,type,received_at) VALUES (?,?,?)",
        )
        .run(event.id, event.type, new Date().toISOString());
      if (fresh.changes) applyEvent(db, config, event);
      s.json({ received: true });
    },
  );
  return r;
}

function churchFor(db: DB, object: Record<string, unknown>) {
  const meta = (object.metadata ?? {}) as Record<string, string>;
  const byId = meta.churchId || (object.client_reference_id as string);
  if (byId && db.prepare("SELECT 1 FROM churches WHERE id=?").get(byId))
    return byId;
  const row = db
    .prepare("SELECT id FROM churches WHERE stripe_customer_id=?")
    .get(String(object.customer ?? "")) as { id: string } | undefined;
  return row?.id ?? null;
}

export function applyEvent(db: DB, config: BillingConfig, event: StripeEvent) {
  const o = event.data.object;
  const church = churchFor(db, o);
  if (!church) return;
  if (event.type === "checkout.session.completed") {
    const meta = (o.metadata ?? {}) as Record<string, string>;
    db.prepare(
      "UPDATE churches SET stripe_customer_id=COALESCE(?,stripe_customer_id),stripe_subscription_id=?,plan=COALESCE(?,plan),status=CASE WHEN ?='paid' THEN 'active' ELSE status END WHERE id=?",
    ).run(
      (o.customer as string) ?? null,
      (o.subscription as string) ?? null,
      meta.plan ?? null,
      String(o.payment_status ?? ""),
      church,
    );
    return;
  }
  if (
    event.type === "customer.subscription.created" ||
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    const status =
      event.type === "customer.subscription.deleted"
        ? "canceled"
        : statusFromStripe(String(o.status));
    const items = (o.items as { data?: { price?: { id?: string } }[] })?.data;
    const priceId = items?.[0]?.price?.id;
    const plan = config.plans.find((p) => p.priceId === priceId)?.id ?? null;
    db.prepare(
      "UPDATE churches SET stripe_subscription_id=?,status=COALESCE(?,status),plan=COALESCE(?,plan) WHERE id=?",
    ).run(String(o.id), status, plan, church);
  }
}
