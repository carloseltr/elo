import { Capacitor } from "@capacitor/core";
import { trimBase } from "./links";

const env = import.meta.env;
/** Executando dentro do app iOS/Android. */
export const isNative = Capacitor.isNativePlatform();
/** Compilado para os apps das lojas (nunca exibe recursos de demonstração). */
export const nativeBuild = env.VITE_ELO_TARGET === "native" || isNative;
export const channel: "development" | "production" =
  env.VITE_ELO_CHANNEL === "production" ? "production" : "development";
/** Vazio = mesma origem (web local). No app, URL HTTPS da API. */
export const apiBase = trimBase(env.VITE_API_BASE_URL);
/** Domínio dos links públicos do culto. No web local, o endereço aberto. */
export const linkBase =
  trimBase(env.VITE_PUBLIC_LINK_BASE) ||
  (nativeBuild || typeof location === "undefined" ? "" : location.origin);
/** Contato de suporte e privacidade exibido no app (exigido pelas lojas). */
export const supportEmail = (env.VITE_SUPPORT_EMAIL || "").trim() || null;
export const apiUrl = (path: string) => apiBase + "/api" + path;
/** Painel web da liderança servido pela API em /app (produção). */
export const PANEL_BASE = "/app";
export const panelMode =
  !nativeBuild &&
  typeof location !== "undefined" &&
  (location.pathname === PANEL_BASE ||
    location.pathname.startsWith(PANEL_BASE + "/"));
