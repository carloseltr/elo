import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { z } from "zod";
import { openDb, seedDb } from "./db";
import type { ServerConfig } from "./config";
import { worshipRoutes } from "./worship/routes";
import { libraryRoutes } from "./library/routes";
import { contentRoutes } from "./community/content";
import { personalRoutes } from "./personal/routes";
import { communityRoutes } from "./community/routes";
import { adminRoutes } from "./admin/routes";
import { safetyRoutes } from "./community/safety";
import { churchAccountRoutes } from "./church/accounts";
import {
  DEMO_SESSION_MS,
  SESSION_COOKIE,
  createSession,
  getIdentity,
  isSameOrigin,
  revokeSession,
} from "./auth/session";
import { authRoutes, setSessionCookie } from "./auth/routes";
import { createMailer, type Mailer } from "./auth/mailer";
import { NATIVE_ORIGINS } from "./config";
import { appLinkRoutes, landingRoutes } from "./links";
import { billingRoutes, billingWebhook } from "./billing/routes";
import type { StripeGateway } from "./billing/stripe";
import { siteRoutes } from "./site";
import {
  HttpError,
  requireIdentity,
  requireRole,
  getMembership,
} from "./auth/authorization";
export type AppOptions = Pick<ServerConfig, "dbPath" | "demoMode"> &
  Partial<Omit<ServerConfig, "dbPath" | "demoMode">> & {
    /** Substitui o transporte configurado (testes). */
    mailer?: Mailer | null;
    /** Substitui o cliente do Stripe (testes). */
    stripe?: StripeGateway;
  };
export function createApp(options: AppOptions) {
  const db = openDb(options.dbPath);
  if (options.demoMode) seedDb(db);
  const app = express();
  app.locals.db = db;
  app.disable("x-powered-by");
  app.set("trust proxy", options.trustProxy ?? false);
  // Webhook do Stripe antes do JSON: a assinatura é conferida sobre o corpo bruto.
  app.use(billingWebhook(db, options.billing ?? null));
  app.use(express.json({ limit: "64kb" }));
  const allowedOrigins = new Set(options.allowedOrigins ?? NATIVE_ORIGINS);
  const mailer =
    options.mailer !== undefined
      ? options.mailer
      : createMailer(options.mail ?? { transport: "none" });
  app.locals.mailer = mailer;
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("X-Content-Type-Options", "nosniff");
    const origin = req.headers.origin;
    // CORS somente para os apps e origens listadas; nunca com credenciais (cookies).
    const listed = !!origin && allowedOrigins.has(origin);
    if (listed) {
      res.set("Access-Control-Allow-Origin", origin);
      res.vary("Origin");
    }
    if (req.method === "OPTIONS") {
      if (!listed) {
        next(new HttpError(403, "Origem não autorizada."));
        return;
      }
      res.set(
        "Access-Control-Allow-Methods",
        "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      );
      res.set("Access-Control-Allow-Headers", "Authorization,Content-Type");
      res.set("Access-Control-Max-Age", "600");
      res.status(204).end();
      return;
    }
    if (
      !["GET", "HEAD"].includes(req.method) &&
      !listed &&
      !isSameOrigin(req)
    ) {
      next(new HttpError(403, "Origem não autorizada."));
      return;
    }
    next();
  });
  app.get("/api/health", (_q, s) =>
    s.json({
      ok: true,
      demoMode: options.demoMode,
      env: options.env ?? "development",
    }),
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
      auth: { email: !!mailer },
      platformAdmin:
        !!user?.email && (options.platformAdmins ?? []).includes(user.email),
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
    revokeSession(db, q);
    const token = createSession(db, profile, DEMO_SESSION_MS);
    setSessionCookie(q, s, token, DEMO_SESSION_MS);
    s.json({ ok: true });
  });
  app.delete("/api/session", (q, s) => {
    revokeSession(db, q);
    s.clearCookie(SESSION_COOKIE, { path: "/" });
    s.json({ ok: true });
  });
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
  app.use("/api", authRoutes(db, mailer, options.reviewLogin ?? null));
  app.use(
    "/api",
    churchAccountRoutes(db, {
      trialDays: options.trialDays ?? 14,
      platformAdmins: options.platformAdmins ?? [],
    }),
  );
  app.use(
    "/api",
    billingRoutes(db, {
      config: options.billing ?? null,
      publicBaseUrl: options.publicBaseUrl ?? null,
      gateway: options.stripe,
    }),
  );
  app.use("/api", adminRoutes(db));
  app.use("/api", safetyRoutes(db));
  app.use("/api", contentRoutes(db));
  app.use("/api", personalRoutes(db));
  app.use("/api", communityRoutes(db));
  app.use("/api", worshipRoutes(db));
  app.use("/api", libraryRoutes());

  app.use("/api", (_q, _s, next) =>
    next(new HttpError(404, "Recurso não encontrado.")),
  );
  app.use(
    appLinkRoutes(
      options.appLinks ?? {
        appleAppIds: [],
        androidPackage: null,
        androidFingerprints: [],
      },
    ),
  );
  // Somente API (produção): página leve para links do culto, sem a interface web.
  if (options.serveWeb === false) {
    app.use(
      siteRoutes(db, {
        plans: options.billing?.plans ?? [],
        stores: options.stores ?? { appStore: null, playStore: null },
        supportEmail: options.supportEmail ?? null,
        trialDays: options.trialDays ?? 14,
        panel: !!options.servePanel,
      }),
    );
    app.use(
      landingRoutes(
        options.stores ?? { appStore: null, playStore: null },
        options.supportEmail ?? null,
      ),
    );
  }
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
