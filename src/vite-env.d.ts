/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_ELO_TARGET?: "web" | "native";
  readonly VITE_ELO_CHANNEL?: "development" | "production";
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_PUBLIC_LINK_BASE?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
