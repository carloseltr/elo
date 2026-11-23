// Validação das variáveis do build dos apps (iOS/Android). Sem dependências.
import { readFileSync } from "node:fs";

const policy = () =>
  JSON.parse(
    readFileSync(
      new URL("../src/shared/legal/privacy.json", import.meta.url),
      "utf8",
    ),
  );
export function nativeBuildEnv(env) {
  const problems = [];
  const insecure = env.ELO_ALLOW_INSECURE_API === "1";
  let channel = env.ELO_CHANNEL || "development";
  if (!["development", "production"].includes(channel))
    problems.push(`ELO_CHANNEL inválido: ${channel}.`);
  const parse = (name) => {
    const raw = (env[name] || "").trim().replace(/\/+$/, "");
    if (!raw) return "";
    try {
      const url = new URL(raw);
      if (url.search || url.hash) throw new Error();
      return raw;
    } catch {
      problems.push(`${name} não é uma URL válida.`);
      return "";
    }
  };
  const api = parse("VITE_API_BASE_URL");
  const links = parse("VITE_PUBLIC_LINK_BASE");
  if (!api && !problems.length)
    problems.push(
      "VITE_API_BASE_URL é obrigatório: o app não usa localhost nem a mesma origem.",
    );
  if (api && !api.startsWith("https://")) {
    if (!insecure)
      problems.push(
        "VITE_API_BASE_URL deve usar HTTPS. Para emulador local use ELO_ALLOW_INSECURE_API=1 (somente desenvolvimento).",
      );
    else if (channel === "production")
      problems.push("Build de produção não aceita API sem HTTPS.");
  }
  if (links && !links.startsWith("https://"))
    problems.push("VITE_PUBLIC_LINK_BASE deve usar HTTPS.");
  const support = (env.VITE_SUPPORT_EMAIL || "").trim();
  if (support && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(support))
    problems.push("VITE_SUPPORT_EMAIL inválido.");
  if (channel === "production") {
    if (!support)
      problems.push(
        "Build de produção exige VITE_SUPPORT_EMAIL (contato exigido pelas lojas).",
      );
    const legal = env.ELO_POLICY_OVERRIDE
      ? JSON.parse(env.ELO_POLICY_OVERRIDE)
      : policy();
    if (!legal.approved || Object.values(legal.values).some((v) => !v))
      problems.push(
        "Política de privacidade em rascunho: complete e aprove src/shared/legal/privacy.json antes do build de produção.",
      );
  }
  if (channel === "production" && insecure)
    problems.push("ELO_ALLOW_INSECURE_API não é permitido em produção.");
  return {
    problems,
    vite: {
      VITE_ELO_TARGET: "native",
      VITE_ELO_CHANNEL: channel,
      VITE_API_BASE_URL: api,
      VITE_PUBLIC_LINK_BASE: links,
      VITE_SUPPORT_EMAIL: support,
    },
  };
}
