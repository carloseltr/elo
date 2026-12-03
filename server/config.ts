export const NATIVE_ORIGINS = ["capacitor://localhost", "https://localhost"];

export type MailConfig =
  | { transport: "none" }
  | { transport: "log" }
  | { transport: "file"; outboxPath: string }
  | { transport: "smtp"; smtpUrl: string; from: string };

export type AppLinksConfig = {
  appleAppIds: string[];
  androidPackage: string | null;
  androidFingerprints: string[];
};

export type ServerConfig = {
  env: "development" | "production";
  demoMode: boolean;
  host: string;
  port: number;
  dbPath: string;
  trustProxy: string | number | boolean;
  publicBaseUrl: string | null;
  allowedOrigins: string[];
  serveWeb: boolean;
  mail: MailConfig;
  appLinks: AppLinksConfig;
  stores: { appStore: string | null; playStore: string | null };
  supportEmail: string | null;
  reviewLogin: { email: string; code: string } | null;
  trialDays: number;
  platformAdmins: string[];
  billing: BillingConfig | null;
  /** Serve o painel web da liderança em /app (produção). */
  servePanel: boolean;
};

export type BillingPlan = {
  id: string;
  name: string;
  priceId: string;
  /** Texto exibido (ex.: "R$ 99/mês"); o valor cobrado vem do preço no Stripe. */
  priceLabel: string;
  features: string[];
};
export type BillingConfig = {
  secretKey: string;
  webhookSecret: string;
  plans: BillingPlan[];
};

function parsePlans(raw: string, problems: string[]): BillingPlan[] {
  try {
    const plans = JSON.parse(raw) as BillingPlan[];
    if (!Array.isArray(plans) || !plans.length) throw new Error();
    for (const p of plans)
      if (
        !/^[a-z0-9-]{2,30}$/.test(p.id) ||
        !p.name ||
        !/^price_[A-Za-z0-9]+$/.test(p.priceId) ||
        !p.priceLabel
      )
        throw new Error();
    return plans.map((p) => ({ ...p, features: p.features ?? [] }));
  } catch {
    problems.push(
      'BILLING_PLANS deve ser JSON: [{"id","name","priceId":"price_...","priceLabel","features":[]}].',
    );
    return [];
  }
}

export class ConfigError extends Error {
  constructor(public problems: string[]) {
    super(
      "Configuração inválida para iniciar o Elo:\n- " + problems.join("\n- "),
    );
  }
}

const list = (value?: string) =>
  (value || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

function parseTrustProxy(value?: string): string | number | boolean {
  if (!value || value === "false") return false;
  if (value === "true") return true;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

function isOrigin(value: string) {
  try {
    const url = new URL(value);
    return url.origin === value || value === "capacitor://localhost";
  } catch {
    return false;
  }
}

/** Lê e valida a configuração. Em produção, recusa qualquer requisito ausente. */
export function loadConfig(
  env: Record<string, string | undefined> = process.env,
): ServerConfig {
  const production = env.ELO_ENV === "production";
  const problems: string[] = [];
  const demoMode = env.DEMO_MODE === "true";
  const transport = env.MAIL_TRANSPORT || "none";
  let mail: MailConfig;
  if (transport === "smtp")
    mail = {
      transport,
      smtpUrl: env.SMTP_URL || "",
      from: env.MAIL_FROM || "",
    };
  else if (transport === "file")
    mail = {
      transport,
      outboxPath: env.MAIL_OUTBOX_PATH || "data/outbox.jsonl",
    };
  else if (transport === "log" || transport === "none") mail = { transport };
  else {
    problems.push(`MAIL_TRANSPORT desconhecido: ${transport}.`);
    mail = { transport: "none" };
  }
  const extraOrigins = list(env.ALLOWED_ORIGINS);
  for (const origin of extraOrigins)
    if (!isOrigin(origin))
      problems.push(`Origem inválida em ALLOWED_ORIGINS: ${origin}.`);
  const publicBaseUrl = env.PUBLIC_BASE_URL?.replace(/\/+$/, "") || null;
  if (publicBaseUrl && !/^https?:\/\/[^/]+$/.test(publicBaseUrl))
    problems.push("PUBLIC_BASE_URL deve ser somente esquema e domínio.");
  const port = Number(env.PORT || 4173);
  if (!Number.isInteger(port) || port <= 0) problems.push("PORT inválida.");

  if (env.REVIEW_LOGIN_EMAIL || env.REVIEW_LOGIN_CODE) {
    const code = env.REVIEW_LOGIN_CODE || "";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(env.REVIEW_LOGIN_EMAIL || ""))
      problems.push("REVIEW_LOGIN_EMAIL inválido.");
    if (
      !/^\d{6}$/.test(code) ||
      /^(\d)\1{5}$/.test(code) ||
      "0123456789".includes(code) ||
      "9876543210".includes(code)
    )
      problems.push(
        "REVIEW_LOGIN_CODE deve ter 6 dígitos, sem repetições ou sequências.",
      );
  }
  if (
    env.TRIAL_DAYS &&
    (!/^\d+$/.test(env.TRIAL_DAYS) ||
      +env.TRIAL_DAYS < 1 ||
      +env.TRIAL_DAYS > 90)
  )
    problems.push("TRIAL_DAYS deve ser um número de 1 a 90.");
  for (const name of ["APP_STORE_URL", "PLAY_STORE_URL"])
    if (env[name] && !/^https:\/\//.test(env[name]!))
      problems.push(`${name} deve usar HTTPS.`);
  for (const id of list(env.APPLE_APP_IDS))
    if (!/^[A-Z0-9]{10}\.[A-Za-z0-9.-]+$/.test(id))
      problems.push(
        `APPLE_APP_IDS inválido (use EQUIPE.identificador): ${id}.`,
      );
  for (const fp of list(env.ANDROID_SHA256_CERT_FINGERPRINTS))
    if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp))
      problems.push(`Impressão digital SHA-256 inválida: ${fp}.`);
  let billing: BillingConfig | null = null;
  if (env.STRIPE_SECRET_KEY || env.STRIPE_WEBHOOK_SECRET || env.BILLING_PLANS) {
    if (!/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/.test(env.STRIPE_SECRET_KEY || ""))
      problems.push("STRIPE_SECRET_KEY ausente ou inválida.");
    if (!/^whsec_[A-Za-z0-9]+$/.test(env.STRIPE_WEBHOOK_SECRET || ""))
      problems.push("STRIPE_WEBHOOK_SECRET ausente ou inválido.");
    if (production && /_test_/.test(env.STRIPE_SECRET_KEY || ""))
      problems.push("Produção não aceita chave de teste do Stripe.");
    billing = {
      secretKey: env.STRIPE_SECRET_KEY || "",
      webhookSecret: env.STRIPE_WEBHOOK_SECRET || "",
      plans: parsePlans(env.BILLING_PLANS || "", problems),
    };
    if (billing.plans.length && !publicBaseUrl)
      problems.push("A cobrança exige PUBLIC_BASE_URL (retorno do checkout).");
  }
  if (production) {
    if (demoMode)
      problems.push(
        "DEMO_MODE=true não é permitido com ELO_ENV=production: os perfis de demonstração não são autenticação.",
      );
    if (!publicBaseUrl?.startsWith("https://"))
      problems.push("PUBLIC_BASE_URL HTTPS é obrigatório em produção.");
    if (mail.transport !== "smtp")
      problems.push(
        "Produção exige MAIL_TRANSPORT=smtp para enviar os códigos de acesso.",
      );
    else {
      if (!/^smtps?:\/\//.test(mail.smtpUrl))
        problems.push("SMTP_URL ausente ou inválido.");
      if (!/^[^@\s<>]+@[^@\s<>]+$|<[^@\s<>]+@[^@\s<>]+>$/.test(mail.from))
        problems.push("MAIL_FROM ausente ou inválido.");
    }
    for (const origin of extraOrigins)
      if (origin.startsWith("http://"))
        problems.push(`Origem sem HTTPS não permitida em produção: ${origin}.`);
    if (!env.SUPPORT_EMAIL?.includes("@"))
      problems.push(
        "SUPPORT_EMAIL é obrigatório em produção (contato de suporte e privacidade).",
      );
    if (!env.DB_PATH)
      problems.push("DB_PATH é obrigatório em produção (volume persistente).");
  }
  if (problems.length) throw new ConfigError(problems);
  return {
    env: production ? "production" : "development",
    demoMode,
    host: env.HOST || (production ? "0.0.0.0" : "127.0.0.1"),
    port,
    dbPath: env.DB_PATH || "data/elo.sqlite",
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    publicBaseUrl,
    allowedOrigins: [...new Set([...NATIVE_ORIGINS, ...extraOrigins])],
    serveWeb: !production,
    servePanel: production && env.SERVE_PANEL === "true",
    billing,
    mail,
    supportEmail: env.SUPPORT_EMAIL?.trim() || null,
    trialDays: Number(env.TRIAL_DAYS || 14),
    platformAdmins: list(env.PLATFORM_ADMIN_EMAILS).map((e) => e.toLowerCase()),
    reviewLogin: env.REVIEW_LOGIN_EMAIL
      ? {
          email: env.REVIEW_LOGIN_EMAIL.trim().toLowerCase(),
          code: env.REVIEW_LOGIN_CODE || "",
        }
      : null,
    stores: {
      appStore: env.APP_STORE_URL || null,
      playStore: env.PLAY_STORE_URL || null,
    },
    appLinks: {
      appleAppIds: list(env.APPLE_APP_IDS),
      androidPackage: env.ANDROID_PACKAGE || null,
      androidFingerprints: list(env.ANDROID_SHA256_CERT_FINGERPRINTS),
    },
  };
}
