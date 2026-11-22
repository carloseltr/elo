# Progresso — Elo mobile

Retomar por aqui. Branch `feat/mobile-stores`; referência funcionando em `feat/elo`.
Observação do ambiente: o shell herda variáveis `GIT_CONFIG_*` incompletas; use `env -u GIT_CONFIG_COUNT git ...`.

- 22/11 — Linha de base: tipos OK, 27/27 testes. Especificação e plano escritos (`docs/mobile/`).
- 22/11 — Entrega 1: `server/config.ts` (demo desligado por padrão, produção recusa demo/configuração incompleta), HOST/TRUST_PROXY, scripts `dev`/`start:demo`. 33/33 testes.
- 22/11 — Entrega 2: Capacitor 8.6.0 (ios/ via SPM, android/), `npm run build:native` (exige API HTTPS), catálogo no pacote, SW só no web, NativeBridge (links, voltar, retomada), QR por `VITE_PUBLIC_LINK_BASE`, último culto lembrado, área segura. 38 testes, e2e 18/18 (prod).
