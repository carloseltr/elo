# Progresso — Elo mobile

Retomar por aqui. Branch `feat/mobile-stores`; referência funcionando em `feat/elo`.
Observação do ambiente: o shell herda variáveis `GIT_CONFIG_*` incompletas; use `env -u GIT_CONFIG_COUNT git ...`.

- 22/11 — Linha de base: tipos OK, 27/27 testes. Especificação e plano escritos (`docs/mobile/`).
- 22/11 — Entrega 1: `server/config.ts` (demo desligado por padrão, produção recusa demo/configuração incompleta), HOST/TRUST_PROXY, scripts `dev`/`start:demo`. 33/33 testes.
- 22/11 — Entrega 2: Capacitor 8.6.0 (ios/ via SPM, android/), `npm run build:native` (exige API HTTPS), catálogo no pacote, SW só no web, NativeBridge (links, voltar, retomada), QR por `VITE_PUBLIC_LINK_BASE`, último culto lembrado, área segura. 38 testes, e2e 18/18 (prod).
- 22/11 — Entrega 3: sessões com hash, bearer no app (Keychain/Keystore), cookie só mesma origem, CORS por lista sem credenciais, login por código de e-mail (limites, tentativas), nome no 1º acesso, exclusão de conta, convite da 1ª liderança (`npm run church:create`). 52 testes, e2e web 18/18, e2e do app (`npm run test:e2e:native`) 5/5.
- 22/11 — Entrega 4: `Dockerfile` (instância única, volume `/data`), `.env.example`, `/.well-known` (Apple/Android) por variáveis, página leve `/culto/:codigo` sem SPA, `npm run db:backup`, desligamento com SSE. Smoke local de produção OK. 56 testes; e2e web 18/18; e2e do app 5/5. Guias: `implantacao.md`, `lojas.md`.

## Próximos passos (bloqueados por decisões/contas do proprietário)
Hospedagem + domínio HTTPS, provedor SMTP, identificador/nome definitivos, ícone 1024 px, política de privacidade, Xcode/Android Studio+JDK, contas Apple/Google. Trabalho local possível sem isso: denúncia/bloqueio de conteúdo de usuários, ícones a partir de arte definitiva, intent-filter/Associated Domains quando o domínio existir.
- 23/11 — Rodada “faça tudo” (trabalho local sem contas): denúncia/bloqueio/remoção de membros; `npm run native:configure` (links e identificador); ícones e telas de abertura provisórios (`npm run native:assets`); política de privacidade em rascunho no app e em `/privacidade`, bloqueando build de produção até aprovação; `SUPPORT_EMAIL` obrigatório em produção; conta de avaliação das lojas; `ficha-das-lojas.md`. 69 testes; e2e web 19/19 (prod); e2e do app 6/6.
- 02/12 — Publicado em https://github.com/carloseltr/elo (público, AGPL-3.0-or-later, branch `main`, autoria com e-mail noreply). CI (`.github/workflows/ci.yml`) aguardando permissão `workflow` do gh para envio.
- 02/12 — Comercial, etapa 1 (cadastro e entrada; ver `docs/comercial/especificacao.md`): igreja com situação/teste/plano, cadastro autônomo (web), 402 para liderança com teste vencido ou assinatura inativa, convites por código/link/QR (`/convite/CODIGO`, também como link do app), diretório só de igrejas públicas + as da pessoa, console da plataforma (`PLATFORM_ADMIN_EMAILS`), tela de boas-vindas sem igreja. 77 testes; e2e web 19/19 (prod); e2e do app 7/7. Próximo: etapa 2 (painel web + Stripe).
- 03/12 — Comercial, etapas 2 e 3: cobrança Stripe (checkout, portal, webhook verificado e idempotente, migração v3), painel web em `/app` (`SERVE_PANEL`), tela de assinatura só no web, site de vendas em `/` com captação de interessados e lista no console da plataforma. 85 testes; e2e web 19/19 (prod); e2e do app 7/7. Falta do proprietário: conta Stripe, preços, chaves, além dos bloqueios das lojas.
- 03/12 — Sem contas: lembretes por e-mail do fim do teste (3 dias antes e no fim, uma vez cada) e `npm run launch:check` (prontidão para lançamento). 87 testes.
