import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { openDb, seedDb } from "./db";
import type { ServerConfig } from "./config";
import { worshipRoutes } from "./worship/routes";
import { libraryRoutes } from "./library/routes";
import { contentRoutes } from "./community/content";
import { personalRoutes } from "./personal/routes";
import { communityRoutes } from "./community/routes";
import { adminRoutes } from "./admin/routes";
import { getIdentity, tokenFrom } from "./auth/session";
import {
  HttpError,
  requireIdentity,
  requireRole,
  getMembership,
} from "./auth/authorization";
export type AppOptions = Pick<ServerConfig, "dbPath" | "demoMode"> &
  Partial<Omit<ServerConfig, "dbPath" | "demoMode">>;
export function createApp(options: AppOptions) {
  const db = openDb(options.dbPath);
  if (options.demoMode) seedDb(db);
  const app = express();
  app.locals.db = db;
  app.disable("x-powered-by");
  app.set("trust proxy", options.trustProxy ?? false);
  app.use(express.json({ limit: "64kb" }));
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("X-Content-Type-Options", "nosniff");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers.origin
    ) {
      try {
        if (new URL(req.headers.origin).host !== req.headers.host)
          throw new Error();
      } catch {
        next(new HttpError(403, "Origem não autorizada."));
        return;
      }
    }
    next();
  });
  app.get("/api/health", (_q, s) =>
    s.json({ ok: true, demoMode: options.demoMode }),
  );
  app.get("/api/me", (q, s) => {
    const user = getIdentity(db, q);
    const rows = user
      ? (db
          .prepare("SELECT church_id FROM memberships WHERE user_id=?")
          .all(user.id) as { church_id: string }[])
      : [];
    s.json({
      user,
      memberships: rows.map((r) => getMembership(db, user!.id, r.church_id)),
      demoMode: options.demoMode,
    });
  });
  app.post("/api/demo/sessions", (q, s) => {
    if (!options.demoMode) throw new HttpError(404, "Recurso não disponível.");
    const { profile } = z
      .object({
        profile: z.enum([
          "admin",
          "operator",
          "member",
          "guest",
          "other",
          "leader",
        ]),
      })
      .parse(q.body);
    db.prepare("DELETE FROM auth_sessions WHERE token=?").run(tokenFrom(q));
    const token = randomBytes(32).toString("hex");
    db.prepare("INSERT INTO auth_sessions VALUES (?,?,?)").run(
      token,
      profile,
      Date.now() + 86400000,
    );
    s.cookie("elo_session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: q.secure,
      maxAge: 86400000,
      path: "/",
    });
    s.json({ ok: true });
  });
  app.delete("/api/session", (q, s) => {
    db.prepare("DELETE FROM auth_sessions WHERE token=?").run(tokenFrom(q));
    s.clearCookie("elo_session", { path: "/" });
    s.json({ ok: true });
  });
  app.get("/api/churches", (_q, s) =>
    s.json(
      db
        .prepare("SELECT data FROM churches")
        .all()
        .map((r) => JSON.parse(String(r.data))),
    ),
  );
  app.post("/api/churches/:churchId/membership", (q, s) => {
    const u = requireIdentity(getIdentity(db, q));
    const church = String(q.params.churchId);
    if (!db.prepare("SELECT id FROM churches WHERE id=?").get(church))
      throw new HttpError(404, "Igreja não encontrada.");
    db.prepare(
      "INSERT OR IGNORE INTO memberships VALUES (?,?,'pending','[]',0)",
    ).run(u.id, church);
    s.status(201).json({ ok: true });
  });
  app.get("/api/churches/:churchId/memberships", (q, s) => {
    const church = String(q.params.churchId);
    requireRole(db, getIdentity(db, q), church, ["admin"]);
    s.json(
      db
        .prepare(
          "SELECT user_id,display_name FROM memberships JOIN users ON users.id=memberships.user_id WHERE church_id=?",
        )
        .all(church)
        .map((r) => ({
          ...getMembership(db, String(r.user_id), church),
          displayName: r.display_name,
        })),
    );
  });
  app.use("/api", adminRoutes(db));
  app.use("/api", contentRoutes(db));
  app.use("/api", personalRoutes(db));
  app.use("/api", communityRoutes(db));
  app.use("/api", worshipRoutes(db));
  app.use("/api", libraryRoutes());

  app.use("/api", (_q, _s, next) =>
    next(new HttpError(404, "Recurso não encontrado.")),
  );
  app.use((error: unknown, _q: Request, s: Response, _n: NextFunction) => {
    if (
      error instanceof SyntaxError &&
      "type" in error &&
      error.type === "entity.parse.failed"
    ) {
      s.status(400).json({
        error: {
          code: "INVALID_JSON",
          message: "O conteúdo enviado não é válido.",
        },
      });
      return;
    }
    if (error instanceof z.ZodError) {
      s.status(400).json({
        error: {
          code: "INVALID_INPUT",
          message: "Confira os campos informados.",
        },
      });
      return;
    }
    if (error instanceof HttpError) {
      s.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
      return;
    }
    console.error(error);
    s.status(500).json({
      error: {
        code: "INTERNAL_ERROR",
        message: "Não foi possível concluir. Tente novamente.",
      },
    });
  });
  return app;
}
