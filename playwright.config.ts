import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  use: { baseURL: "http://127.0.0.1:4174", headless: true, channel: "chrome" },
  webServer: {
    command: `PORT=4174 DB_PATH=data/e2e-${Date.now()}.sqlite ${process.env.ELO_E2E_PROD ? "npm run start:demo" : "npm run dev"}`,
    url: "http://127.0.0.1:4174/api/health",
    reuseExistingServer: false,
  },
  timeout: 30000,
});
