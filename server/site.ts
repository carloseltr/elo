import express, { Router } from "express";
import { z } from "zod";
import type { DB } from "./db";
import type { BillingPlan } from "./config";
import { escape, type StoreLinks } from "./links";
import { createLimiter } from "./auth/routes";

export type SiteOptions = {
  plans: BillingPlan[];
  stores: StoreLinks;
  supportEmail: string | null;
  trialDays: number;
  /** Painel web disponível em /painel. */
  panel: boolean;
};

const STYLE = `*{box-sizing:border-box}body{font-family:system-ui,-apple-system,sans-serif;margin:0;color:#183d4d;background:#f6f8f9;line-height:1.5}
a{color:#183d4d}header,section,footer{max-width:1040px;margin:0 auto;padding:40px 20px}
.hero{padding-top:72px}.hero h1{font-size:clamp(30px,5vw,48px);line-height:1.1;margin:0 0 16px}.lead{font-size:20px;max-width:640px}
.cta{display:inline-block;background:#183d4d;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600;margin:8px 8px 0 0}
.cta.alt{background:#fff;color:#183d4d;border:1px solid #183d4d}
.grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}
.card{background:#fff;border-radius:12px;padding:20px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.price{font-size:26px;font-weight:700;margin:8px 0}
form{display:grid;gap:12px;max-width:520px}label{display:grid;gap:4px;font-weight:600}
input,select,textarea{font:inherit;padding:10px;border:1px solid #b8c7ce;border-radius:6px}
.check{display:flex;gap:8px;font-weight:400;align-items:flex-start}
.ok{background:#e3f4e8;padding:12px;border-radius:8px}.err{background:#fde8e8;padding:12px;border-radius:8px}
footer{font-size:14px;color:#4c6b78}`;

const FEATURES: [string, string][] = [
  [
    "Culto ao vivo",
    "Leituras, letras e avisos chegam ao celular da congregação no momento certo, por código ou QR.",
  ],
  [
    "Bíblia e estudos",
    "Bíblia offline, planos de leitura e trilhas de aprendizado para pequenos grupos.",
  ],
  [
    "Comunidade cuidada",
    "Pedidos de oração com moderação, grupos e eventos, com denúncia e bloqueio.",
  ],
  [
    "Privacidade",
    "Notas, diário e orações pessoais ficam privados. Cada igreja só vê os próprios dados.",
  ],
];

/** Site de vendas (página inicial do domínio quando a API roda sem a interface web). */
export function siteRoutes(db: DB, o: SiteOptions) {
  const r = Router();
  const perIp = createLimiter(5, 3_600_000);
  r.use(["/", "/contato"], (_q, s, next) => {
    s.set(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    );
    s.set("X-Content-Type-Options", "nosniff");
    next();
  });

  const page = (notice = "") => {
    const plans = o.plans.length
      ? `<div class="grid">${o.plans
          .map(
            (p) =>
              `<div class="card"><h3>${escape(p.name)}</h3><p class="price">${escape(p.priceLabel)}</p><ul>${p.features
                .map((f) => `<li>${escape(f)}</li>`)
                .join("")}</ul></div>`,
          )
          .join("")}</div>`
      : `<p>Os planos serão publicados em breve. Deixe seu contato abaixo e falaremos com você.</p>`;
    const stores = [
      o.stores.appStore &&
        `<a class="cta alt" href="${escape(o.stores.appStore)}">App Store</a>`,
      o.stores.playStore &&
        `<a class="cta alt" href="${escape(o.stores.playStore)}">Google Play</a>`,
    ]
      .filter(Boolean)
      .join("");
    return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Elo · Aplicativo para igrejas</title><meta name="description" content="Culto conectado, Bíblia, estudos e comunidade no celular da sua igreja.">
<style>${STYLE}</style></head><body>
<header class="hero"><h1>Elo · Fé que nos aproxima</h1>
<p class="lead">O aplicativo da sua igreja: culto ao vivo no celular, Bíblia e estudos, comunidade com cuidado pastoral. Gratuito para os membros; a igreja assina.</p>
${o.panel ? `<a class="cta" href="/app/cadastrar-igreja">Teste grátis por ${o.trialDays} dias</a>` : ""}<a class="cta${o.panel ? " alt" : ""}" href="#contato">Falar com a gente</a>${stores}</header>
<section><h2>O que a sua igreja ganha</h2><div class="grid">${FEATURES.map(
      ([t, d]) => `<div class="card"><h3>${t}</h3><p>${d}</p></div>`,
    ).join("")}</div></section>
<section id="planos"><h2>Planos</h2>${plans}<p>Sem compra dentro do app: a assinatura é feita pela liderança${o.panel ? ' no <a href="/app">painel web</a>' : ""} e pode ser cancelada a qualquer momento.</p></section>
<section id="contato"><h2>Quero o Elo na minha igreja</h2>${notice}
<form method="post" action="/contato">
<label>Seu nome<input name="name" required minlength="2" maxlength="80" autocomplete="name"></label>
<label>E-mail<input name="email" type="email" required maxlength="254" autocomplete="email"></label>
<label>Igreja<input name="church" required minlength="2" maxlength="100"></label>
<label>Cidade<input name="city" required minlength="2" maxlength="100"></label>
<label>Membros (aprox.)<select name="size"><option value="">Prefiro não dizer</option><option>até 100</option><option>100 a 500</option><option>500 a 2.000</option><option>mais de 2.000</option></select></label>
<label>Mensagem (opcional)<textarea name="message" maxlength="1000" rows="3"></textarea></label>
<label class="check"><input type="checkbox" name="consent" value="1" required> Autorizo o contato do Elo por e-mail sobre esta solicitação.</label>
<input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
<button class="cta" type="submit">Enviar</button></form></section>
<footer><a href="/privacidade">Privacidade</a>${o.supportEmail ? ` · <a href="mailto:${escape(o.supportEmail)}">${escape(o.supportEmail)}</a>` : ""} · Código aberto (AGPL-3.0)</footer>
</body></html>`;
  };

  r.get("/", (_q, s) => {
    s.type("html").send(page());
  });
  r.post(
    "/contato",
    express.urlencoded({ extended: false, limit: "8kb" }),
    (q, s) => {
      const body = (q.body ?? {}) as Record<string, string>;
      // Campo isca: robôs preenchem, pessoas não veem.
      if (body.website) {
        s.redirect(303, "/?enviado=1#contato");
        return;
      }
      const v = z
        .object({
          name: z.string().trim().min(2).max(80),
          email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
          church: z.string().trim().min(2).max(100),
          city: z.string().trim().min(2).max(100),
          size: z.string().trim().max(30).optional(),
          message: z.string().trim().max(1000).optional(),
          consent: z.literal("1"),
        })
        .safeParse(body);
      if (!v.success) {
        s.status(400)
          .type("html")
          .send(
            page('<p class="err">Confira os campos e o consentimento.</p>'),
          );
        return;
      }
      if (!perIp(q.ip || "?")) {
        s.status(429)
          .type("html")
          .send(page('<p class="err">Muitos envios. Tente mais tarde.</p>'));
        return;
      }
      db.prepare(
        "INSERT INTO leads (name,email,church,city,size,message,created_at) VALUES (?,?,?,?,?,?,?)",
      ).run(
        v.data.name,
        v.data.email,
        v.data.church,
        v.data.city,
        v.data.size || null,
        v.data.message || null,
        new Date().toISOString(),
      );
      s.type("html").send(
        page(
          '<p class="ok" role="status">Recebemos seu contato. Responderemos por e-mail.</p>',
        ),
      );
    },
  );
  return r;
}
