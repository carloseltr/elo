// Validação das variáveis do build dos apps (iOS/Android). Sem dependências.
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
  if (channel === "production" && insecure)
    problems.push("ELO_ALLOW_INSECURE_API não é permitido em produção.");
  return {
    problems,
    vite: {
      VITE_ELO_TARGET: "native",
      VITE_ELO_CHANNEL: channel,
      VITE_API_BASE_URL: api,
      VITE_PUBLIC_LINK_BASE: links,
    },
  };
}
