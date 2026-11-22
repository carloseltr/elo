import { defineConfig } from "@playwright/test";

// Simula o app das lojas: interface compilada como build nativo, servida em outra
// origem, falando com a API por CORS + token (sem cookies).
// Fixado no processo principal; os processos de teste herdam o mesmo valor.
const run = (process.env.ELO_E2E_RUN ||= String(Date.now()));
export const API = "http://127.0.0.1:4176";
export const APP = "http://127.0.0.1:4177";
export const OUTBOX = `data/e2e-native-outbox-${run}.jsonl`;
process.env.ELO_E2E_OUTBOX = OUTBOX;

export default defineConfig({
  testDir: "tests/e2e-native",
  workers: 1,
  use: { baseURL: APP, headless: true, channel: "chrome" },
  webServer: [
    {
      command: `PORT=4176 DB_PATH=data/e2e-native-${run}.sqlite DEMO_MODE=true MAIL_TRANSPORT=file MAIL_OUTBOX_PATH=${OUTBOX} ALLOWED_ORIGINS=${APP} npm run dev`,
      url: API + "/api/health",
      reuseExistingServer: false,
    },
    {
      command: `ELO_ALLOW_INSECURE_API=1 VITE_API_BASE_URL=${API} node scripts/build-native.mjs && npx vite preview --outDir dist-native --host 127.0.0.1 --port 4177 --strictPort`,
      url: APP,
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
  timeout: 30000,
});
