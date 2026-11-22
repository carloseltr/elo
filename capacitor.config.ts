import type { CapacitorConfig } from "@capacitor/cli";

// Identificador provisório: confirme antes do primeiro envio às lojas (fica permanente).
const appId = process.env.ELO_APP_ID || "app.elo.igreja";

const config: CapacitorConfig = {
  appId,
  appName: "Elo",
  // Arquivos da interface dentro do pacote; nenhum server.url remoto.
  webDir: "dist-native",
  server: {
    androidScheme: "https",
    // Somente para emulador com API local sem HTTPS (nunca em produção).
    ...(process.env.ELO_ALLOW_INSECURE_API === "1" ? { cleartext: true } : {}),
  },
  ios: { contentInset: "never" },
  android: { allowMixedContent: false },
};

export default config;
