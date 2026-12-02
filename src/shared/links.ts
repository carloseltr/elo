const CODE = /^[A-Za-z0-9]{3,12}$/;
const INVITE = /^[A-Za-z2-9]{8}$/;

/** Link público de convite para entrar na igreja. */
export function inviteLink(linkBase: string, code: string) {
  return linkBase && INVITE.test(code)
    ? linkBase + "/convite/" + code.toUpperCase()
    : null;
}

export const trimBase = (value: string | undefined) =>
  (value || "").trim().replace(/\/+$/, "");

/** Endereço público de um culto, ou null quando não há domínio público configurado. */
export function worshipLink(linkBase: string, code: string) {
  return linkBase && CODE.test(code)
    ? linkBase + "/culto/" + code.toUpperCase()
    : null;
}

/**
 * Converte um link recebido pelo sistema (Universal Link / App Link) numa rota interna.
 * Aceita somente o domínio público configurado e rotas conhecidas.
 */
export function routeFromUrl(raw: string, linkBase: string): string | null {
  if (!linkBase) return null;
  let url: URL, base: URL;
  try {
    url = new URL(raw);
    base = new URL(linkBase);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.host !== base.host) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length === 0) return "/";
  if (parts[0] === "culto" && parts.length === 1) return "/culto";
  if (parts[0] === "culto" && parts.length === 2 && CODE.test(parts[1]))
    return "/culto/" + parts[1].toUpperCase();
  if (parts[0] === "convite" && parts.length === 2 && INVITE.test(parts[1]))
    return "/convite/" + parts[1].toUpperCase();
  return null;
}
