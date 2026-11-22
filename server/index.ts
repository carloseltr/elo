import { createApp } from "./app";
import { resolve } from "node:path";
import express from "express";
const port = Number(process.env.PORT || 4173);
const app = createApp({
  dbPath: process.env.DB_PATH || "data/elo.sqlite",
  demoMode: process.env.DEMO_MODE !== "false",
});
if (process.env.NODE_ENV === "production") {
  app.use(express.static(resolve("dist")));
  app.use((_req, res) => res.sendFile(resolve("dist/index.html")));
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: { middlewareMode: true, hmr: { port: port + 10000 } },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
const server = app.listen(port, "127.0.0.1", () =>
  console.log(`Elo disponível em http://127.0.0.1:${port}`),
);
process.on("SIGTERM", () => server.close(() => process.exit(0)));
