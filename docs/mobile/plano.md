# Elo mobile — plano de implementação

Cada entrega termina com `npm run typecheck`, `npm test`, `npm run build` (e `npm run test:e2e` quando a interface muda) e um commit local.

## Entrega 1 — Separação demo × produção no servidor
1. `server/config.ts`: leitura e validação de variáveis; produção recusa demo e configuração incompleta.
2. `server/index.ts`: `HOST`, `TRUST_PROXY`, SPA servida apenas fora de produção.
3. Scripts `dev`/`start:demo` com `DEMO_MODE=true` explícito; Playwright ajustado.
4. Testes de configuração.

## Entrega 2 — Base Capacitor e camada de plataforma no cliente
1. Dependências fixadas: `@capacitor/core|cli|ios|android@8.6.0`, `@capacitor/app@8.1.2`.
2. `src/shared/platform.ts`: `isNative`, `apiBase`, `linkBase`, canal; `api.ts` e `useWorshipStream.ts` usam a URL base.
3. Catálogo público no bundle com fallback offline; service worker só no web.
4. Botão voltar, área segura, retomada, `appUrlOpen` + parser de links, último culto lembrado, QR com domínio configurado.
5. `capacitor.config.ts`, `scripts/check-native-env.mjs`, `npm run build:native`, `npx cap add ios|android`.
6. Testes do parser de links, da validação do build nativo e do catálogo local.

## Entrega 3 — Autenticação real e transporte entre origens
1. Esquema: `users.email`, `auth_sessions` com hash, `email_codes`, `church_invites`; migrações idempotentes.
2. Bearer + cookie same-origin; CORS por lista; origem estrita.
3. Código por e-mail (`server/auth/email.ts`), transportes `smtp` (nodemailer) e `file`/`log` só fora de produção.
4. `PATCH /api/me`, `DELETE /api/me`, `npm run church:create`.
5. Cliente: armazenamento seguro do token (`@aparajita/capacitor-secure-storage@8.0.1`), tela de entrada por e-mail, primeiro nome, exclusão de conta, seletor de perfis só no demo web.
6. Testes de API + e2e de login por e-mail.

## Entrega 4 — Implantação da API (sem publicar)
1. `Dockerfile`, `.dockerignore`, `.env.example`.
2. Associação de domínio (`.well-known`) e página `/culto/:codigo`.
3. `docs/mobile/implantacao.md` e `docs/mobile/lojas.md` com o que falta e quem decide.

## Dependências externas (não bloqueiam as entregas 1–4)
Hospedagem + domínio HTTPS, provedor SMTP, contas Apple Developer e Google Play Console, Xcode/Android Studio/JDK (ou build em nuvem), identificador definitivo, política de privacidade e suporte.
