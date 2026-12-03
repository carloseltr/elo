import { createApp } from "./app";
import { resolve } from "node:path";
import express from "express";
import { loadConfig, ConfigError } from "./config";

let config;
try {
  config = loadConfig();
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}
const app = createApp(config);
// Lembretes do fim do teste: na partida e a cada 6 horas (instância única).
const { sendTrialReminders } = await import("./billing/reminders");
const remind = () =>
  sendTrialReminders(app.locals.db, app.locals.mailer, config.publicBaseUrl).catch(
    (e) => console.error("Lembretes de teste", e),
  );
if (config.env === "production") {
  void remind();
  setInterval(remind, 6 * 3_600_000).unref();
}
if (!config.serveWeb) {
  // Produção: API + site de vendas. Os apps levam a interface dentro do pacote.
  if (config.servePanel) {
    // Painel web da liderança em /app (cadastro da igreja, administração, assinatura).
    app.use(express.static(resolve("dist"), { index: false }));
    app.get(/^\/app(\/.*)?$/, (_req, res) =>
      res.sendFile(resolve("dist/index.html")),
    );
  }
} else if (process.env.NODE_ENV === "production") {
  app.use(express.static(resolve("dist")));
  app.use((_req, res) => res.sendFile(resolve("dist/index.html")));
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: { middlewareMode: true, hmr: { port: config.port + 10000 } },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
const server = app.listen(config.port, config.host, () =>
  console.log(
    `Elo (${config.env}${config.demoMode ? ", demonstração" : ""}) em http://${config.host}:${config.port}`,
  ),
);
process.on("SIGTERM", () => {
  server.close(() => process.exit(0));
  // Conexões do culto (SSE) ficam abertas: encerrá-las para concluir a parada.
  server.closeAllConnections();
  setTimeout(() => process.exit(0), 5000).unref();
});
