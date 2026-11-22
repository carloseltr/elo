# Elo mobile — especificação técnica

Data: 22/11/2026 · Branch: `feat/mobile-stores` (a partir de `feat/elo`, que permanece como versão de referência funcionando).

## Decisões aprovadas pelo proprietário

- Interface React atual empacotada com **Capacitor** em apps iOS e Android.
- Distribuição **somente** pela App Store e pelo Google Play. A versão web/PWA continua existindo apenas como ambiente de desenvolvimento e demonstração local, não como entrega.
- API hospedada na internet (HTTPS). Provedor ainda não confirmado.
- Perfis demonstrativos substituídos por autenticação real nos builds de produção.

## Ambientes

| Ambiente | Como é ativado | Seletor de perfis | Autenticação | Serve a SPA |
| --- | --- | --- | --- | --- |
| Demo local (web) | `npm run dev` / `npm run start:demo` (definem `DEMO_MODE=true`) | Sim, rotulado como demonstração | Perfis + e-mail (código em arquivo/console) | Sim |
| Desenvolvimento nativo | `npm run build:native` com `ELO_CHANNEL=development` | **Nunca** | E-mail | Não (arquivos no pacote) |
| Produção | Servidor com `ELO_ENV=production`; app com `ELO_CHANNEL=production` | **Nunca** | E-mail com código de uso único | Não |

Regras:

1. `DEMO_MODE` passa a ser **desligado por padrão**. O servidor **recusa iniciar** com `ELO_ENV=production` e `DEMO_MODE=true`.
2. Em `ELO_ENV=production` o servidor valida a configuração na partida e recusa iniciar se faltar: `PUBLIC_BASE_URL` HTTPS, transporte de e-mail real (SMTP), remetente, origens permitidas. Uma configuração incompleta nunca sobe como “produção”.
3. O build nativo é recusado sem `VITE_API_BASE_URL` HTTPS. Para emulador local é possível `ELO_ALLOW_INSECURE_API=1`, que força `ELO_CHANNEL=development` e mostra a faixa “Build de desenvolvimento”.
4. O código do seletor de perfis não é exibido em builds nativos, mesmo que o servidor responda `demoMode: true`.

## Base mobile (Capacitor)

- `capacitor.config.ts`, projetos `ios/` e `android/` versionados. Recursos web (JS, CSS, fontes, imagens, catálogo público) vão **dentro do pacote** (`webDir: dist`); nenhum `server.url` remoto.
- Identificador provisório `app.elo.igreja`, substituível por `ELO_APP_ID` antes do primeiro envio às lojas (o identificador fica permanente após o primeiro upload).
- Service worker registrado **apenas** no web. No app, o catálogo público (Bíblia Livre, 6 capítulos, ~62 KB) é importado no bundle e usado sem rede.
- Navegação: botão voltar do Android (volta no histórico; na raiz, minimiza), área segura (`viewport-fit=cover` + `env(safe-area-inset-*)`), retomada do app reconecta o culto e revalida a sessão.
- Links do culto: o QR/“Copiar link” usam `VITE_PUBLIC_LINK_BASE` (`https://<domínio>/culto/CODIGO`). Sem domínio configurado, o app nativo mostra só o código (nunca `capacitor://localhost`). O app trata `appUrlOpen` com parser validado (só o host configurado, só `/culto/CODIGO` e rotas internas conhecidas).
- O último código de culto (dado público) é lembrado para o atalho “Voltar ao culto”.

## Autenticação e sessão

- Sessões guardadas **somente como hash SHA‑256** do token. Tokens antigos em texto deixam de valer.
- Web (mesma origem): cookie `httpOnly`, `SameSite=Lax`, `Secure` atrás de HTTPS.
- Nativo: `Authorization: Bearer <token>`; token guardado em Keychain/Keystore (`@aparajita/capacitor-secure-storage`). O cookie é ignorado em requisições de outra origem.
- Login por e-mail: `POST /api/auth/email/start` envia código de 6 dígitos (validade 10 min, no máximo 5 tentativas, limite de envios por e-mail e por IP). `POST /api/auth/email/verify` cria a conta na primeira vez e abre a sessão. Resposta idêntica para e-mails cadastrados ou não.
- Nome de exibição solicitado no primeiro acesso (`PATCH /api/me`). Nenhum dado sensível adicional.
- **Exclusão de conta no app** (`DELETE /api/me`, com confirmação): remove notas, diário, favoritos, progresso, inscrições, pedidos de oração, vínculos e sessões; registros históricos de culto/moderação ficam anonimizados.
- **Primeira liderança de cada igreja**: comando de administração da plataforma, executado no servidor (`npm run church:create`), cria a igreja e um convite para o e-mail do pastor com papel `admin`. O convite é consumido no primeiro login daquele e-mail. Não há endpoint público para criar igrejas.
- Logout offline: o token é removido da área de uso imediatamente e mantido apenas como “revogação pendente”, enviada ao servidor quando a rede voltar.

## Transporte entre origens

- Lista explícita `ALLOWED_ORIGINS` (padrão inclui `capacitor://localhost` e `https://localhost`). CORS só para origens da lista; **sem** `Access-Control-Allow-Credentials`.
- Escritas com `Origin` fora da lista e fora da mesma origem continuam rejeitadas (403).
- `TRUST_PROXY` configurável para `req.secure`/IP corretos atrás do proxy HTTPS.
- O fluxo SSE do culto é público (não carrega dados privados) e funciona entre origens via CORS. Se partes privadas forem para tempo real, usar tíquete curto — fora deste escopo.

## Implantação da API

- `Dockerfile` neutro de provedor (Node 24), `HOST=0.0.0.0`, banco SQLite em volume (`DB_PATH=/data/elo.sqlite`), **instância única** (os ouvintes SSE ficam em memória).
- `GET /.well-known/apple-app-site-association` e `/.well-known/assetlinks.json` gerados a partir de variáveis (`APPLE_APP_IDS`, `ANDROID_PACKAGE`, `ANDROID_SHA256_CERT_FINGERPRINTS`); 404 enquanto não configurados.
- Página leve `/culto/:codigo` no domínio da API para quem ainda não tem o app (código e instrução), sem servir a SPA.
- Nada é publicado nem contratado sem o proprietário.

## Fora deste escopo

Postgres/escala horizontal, push notifications, login social (exigiria “Entrar com a Apple”), conteúdo bíblico adicional, letras da Harpa, build assinado e envio às lojas.

## Critérios de aceite desta etapa

- Tipos, testes de API/unidade, build web, build nativo e os 18 cenários e2e existentes passam.
- Testes novos cobrem: configuração de produção recusada sem requisitos, demo desligado por padrão, hash de token, bearer, CORS, código de e-mail (expiração, tentativas, limite), convite de liderança, exclusão de conta, isolamento entre igrejas preservado, parser de links e associação de domínios.
- Nenhum texto do app ou da documentação apresenta configuração incompleta como produção funcional.
