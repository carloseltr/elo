import { createHmac, timingSafeEqual } from "node:crypto";

/** Operações do Stripe usadas pelo Elo (substituível nos testes). */
export type StripeGateway = {
  createCustomer(input: {
    email: string;
    name: string;
    churchId: string;
  }): Promise<{ id: string }>;
  createCheckout(input: {
    customer: string;
    priceId: string;
    churchId: string;
    plan: string;
    successUrl: string;
    cancelUrl: string;
  }): Promise<{ url: string }>;
  createPortal(input: {
    customer: string;
    returnUrl: string;
  }): Promise<{ url: string }>;
};

function form(data: Record<string, string>) {
  return new URLSearchParams(data).toString();
}

/** Cliente mínimo da API REST do Stripe (sem SDK). */
export function stripeGateway(secretKey: string): StripeGateway {
  async function call(path: string, data: Record<string, string>) {
    const res = await fetch("https://api.stripe.com/v1/" + path, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + secretKey,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form(data),
    });
    const body = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      const message = (body.error as { message?: string } | undefined)
        ?.message;
      throw new Error("Stripe " + res.status + ": " + (message || path));
    }
    return body;
  }
  return {
    async createCustomer({ email, name, churchId }) {
      const c = await call("customers", {
        email,
        name,
        "metadata[churchId]": churchId,
      });
      return { id: String(c.id) };
    },
    async createCheckout(i) {
      const c = await call("checkout/sessions", {
        mode: "subscription",
        customer: i.customer,
        client_reference_id: i.churchId,
        "line_items[0][price]": i.priceId,
        "line_items[0][quantity]": "1",
        "subscription_data[metadata][churchId]": i.churchId,
        "subscription_data[metadata][plan]": i.plan,
        "metadata[churchId]": i.churchId,
        "metadata[plan]": i.plan,
        success_url: i.successUrl,
        cancel_url: i.cancelUrl,
        locale: "pt-BR",
      });
      return { url: String(c.url) };
    },
    async createPortal({ customer, returnUrl }) {
      const c = await call("billing_portal/sessions", {
        customer,
        return_url: returnUrl,
      });
      return { url: String(c.url) };
    },
  };
}

/** Assina um corpo como o Stripe faz (usado nos testes). */
export function signPayload(payload: string, secret: string, t: number) {
  const v1 = createHmac("sha256", secret)
    .update(t + "." + payload)
    .digest("hex");
  return `t=${t},v1=${v1}`;
}

/**
 * Verifica o cabeçalho Stripe-Signature (HMAC-SHA256 de "t.corpo"),
 * com tolerância de 5 minutos contra reenvio.
 */
export function verifySignature(
  payload: string,
  header: string | undefined,
  secret: string,
  now = Date.now(),
  toleranceSec = 300,
) {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.split("="));
  const t = Number(parts.find(([k]) => k === "t")?.[1]);
  if (!Number.isFinite(t) || Math.abs(now / 1000 - t) > toleranceSec)
    return false;
  const expected = Buffer.from(
    createHmac("sha256", secret)
      .update(t + "." + payload)
      .digest("hex"),
  );
  return parts
    .filter(([k]) => k === "v1")
    .some(([, v]) => {
      const got = Buffer.from(v || "");
      return got.length === expected.length && timingSafeEqual(got, expected);
    });
}
