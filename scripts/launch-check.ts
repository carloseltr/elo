/**
 * Verificador de prontidão para lançamento: `npm run launch:check`
 * (use as mesmas variáveis do servidor de produção). Não acessa a rede.
 */
import { existsSync } from "node:fs";
import { loadConfig, ConfigError } from "../server/config";
import { policyProblems } from "../src/shared/legal";

const env: Record<string, string | undefined> = { ...process.env, ELO_ENV: "production" };
const blockers: string[] = [];
const pending: string[] = [];
let config: ReturnType<typeof loadConfig> | null = null;
try {
  config = loadConfig(env);
} catch (e) {
  if (!(e instanceof ConfigError)) throw e;
  blockers.push(...e.problems);
}
blockers.push(
  ...policyProblems(env.SUPPORT_EMAIL).map((p) => "Privacidade: " + p),
);
if (!config?.billing) pending.push("Cobrança Stripe não configurada (STRIPE_*, BILLING_PLANS): igrejas não conseguem assinar sozinhas.");
if (env.SERVE_PANEL !== "true") pending.push("SERVE_PANEL=true ausente: sem painel web em /app.");
if (!config?.platformAdmins.length) pending.push("PLATFORM_ADMIN_EMAILS vazio: ninguém acessa o console da plataforma.");
if (!env.APP_STORE_URL || !env.PLAY_STORE_URL) pending.push("APP_STORE_URL/PLAY_STORE_URL ausentes: o site não mostra os links das lojas.");
if (!env.APPLE_APP_IDS || !env.ANDROID_PACKAGE || !env.ANDROID_SHA256_CERT_FINGERPRINTS) pending.push("Links do app (APPLE_APP_IDS, ANDROID_PACKAGE, ANDROID_SHA256_CERT_FINGERPRINTS) incompletos.");
if (!env.REVIEW_LOGIN_EMAIL) pending.push("REVIEW_LOGIN_EMAIL ausente: conta de avaliação das lojas.");
if ((env.ELO_APP_ID || "app.elo.igreja") === "app.elo.igreja") pending.push("Identificador do app ainda é o provisório (app.elo.igreja).");
if (!existsSync("dist/index.html")) pending.push("dist/ não gerado (npm run build) — necessário para o painel.");

console.log(blockers.length ? "\nImpedem o lançamento:" : "\nNenhum impedimento de configuração.");
for (const b of blockers) console.log("  ✗ " + b);
if (pending.length) console.log("\nPendências recomendadas:");
for (const p of pending) console.log("  • " + p);
console.log("\nFora do código: contas Apple/Google, compilação e assinatura dos apps, revisão das lojas.\n");
process.exit(blockers.length ? 1 : 0);
