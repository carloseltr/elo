import { Router } from "express";
import type { AppLinksConfig } from "./config";
import { renderPolicy } from "../src/shared/legal";

const CODE = /^[A-Za-z0-9]{3,12}$/;
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

export type StoreLinks = {
  appStore?: string | null;
  playStore?: string | null;
};

/** Associação de domínio (Universal Links / App Links). 404 enquanto não configurada. */
export function appLinkRoutes(links: AppLinksConfig) {
  const r = Router();
  r.get("/.well-known/apple-app-site-association", (_q, s) => {
    if (!links.appleAppIds.length) {
      s.status(404).end();
      return;
    }
    s.type("application/json").send(
      JSON.stringify({
        applinks: {
          details: [
            {
              appIDs: links.appleAppIds,
              components: [
                { "/": "/culto/*" },
                { "/": "/culto" },
                { "/": "/convite/*" },
              ],
            },
          ],
        },
      }),
    );
  });
  r.get("/.well-known/assetlinks.json", (_q, s) => {
    if (!links.androidPackage || !links.androidFingerprints.length) {
      s.status(404).end();
      return;
    }
    s.json([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: links.androidPackage,
          sha256_cert_fingerprints: links.androidFingerprints,
        },
      },
    ]);
  });
  return r;
}

/** Página leve para quem abre o link do culto sem o app instalado (sem servir a SPA). */
export function landingRoutes(
  stores: StoreLinks,
  supportEmail: string | null = null,
) {
  const r = Router();
  const page = (title: string, body: string) => `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title>
<style>body{font-family:system-ui,sans-serif;margin:0;background:#f6f8f9;color:#183d4d}main{max-width:480px;margin:0 auto;padding:48px 16px}h1{font-size:26px}.code{font-size:40px;font-weight:700;letter-spacing:4px}a{color:#183d4d}</style>
</head><body><main>${body}</main></body></html>`;
  const storeList = () => {
    const items = [
      stores.appStore &&
        `<li><a href="${escape(stores.appStore)}">App Store</a></li>`,
      stores.playStore &&
        `<li><a href="${escape(stores.playStore)}">Google Play</a></li>`,
    ].filter(Boolean);
    return items.length
      ? `<p>Baixe o app:</p><ul>${items.join("")}</ul>`
      : "<p>O aplicativo Elo estará disponível nas lojas.</p>";
  };
  r.use((_q, s, next) => {
    s.set(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    );
    s.set("X-Content-Type-Options", "nosniff");
    next();
  });
  r.get("/culto/:code", (q, s) => {
    const code = String(q.params.code);
    if (!CODE.test(code)) {
      s.status(404)
        .type("html")
        .send(page("Elo", "<h1>Culto não encontrado</h1>"));
      return;
    }
    s.type("html").send(
      page(
        "Acompanhar culto · Elo",
        `<h1>Acompanhe o culto no Elo</h1><p>Abra o aplicativo, toque em “Culto ao vivo” e informe o código:</p><p class="code">${escape(code.toUpperCase())}</p>${storeList()}`,
      ),
    );
  });
  r.get("/convite/:code", (q, s) => {
    const code = String(q.params.code);
    if (!/^[A-Za-z2-9]{8}$/.test(code)) {
      s.status(404)
        .type("html")
        .send(page("Elo", "<h1>Convite não encontrado</h1>"));
      return;
    }
    s.type("html").send(
      page(
        "Convite · Elo",
        `<h1>Você foi convidado para uma igreja no Elo</h1><p>Abra o aplicativo, entre na sua conta e use o código de convite:</p><p class="code">${escape(code.toUpperCase())}</p>${storeList()}`,
      ),
    );
  });
  r.get("/privacidade", (_q, s) => {
    const policy = renderPolicy(supportEmail);
    s.type("html").send(
      page(
        policy.title,
        (policy.draft
          ? '<p style="background:#fff3cd;padding:12px;border-radius:6px"><strong>Rascunho em revisão.</strong> Este texto ainda não é a política vigente.</p>'
          : "") +
          `<h1>${escape(policy.title)}</h1>` +
          policy.sections
            .map(
              (sec) =>
                `<h2>${escape(sec.title)}</h2>` +
                sec.paragraphs.map((p) => `<p>${escape(p)}</p>`).join(""),
            )
            .join(""),
      ),
    );
  });
  r.get("/", (_q, s) => {
    s.type("html").send(
      page(
        "Elo",
        `<h1>Elo · Fé que nos aproxima</h1><p>Culto conectado, aprendizado e comunidade para a sua igreja.</p>${storeList()}`,
      ),
    );
  });
  return r;
}
