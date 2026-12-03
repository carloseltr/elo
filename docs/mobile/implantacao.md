# Implantação da API — guia preparado (nada foi publicado)

Status: **preparado e testado localmente; não implantado.** Nenhuma hospedagem foi contratada nem conectada. O `Dockerfile` não foi construído nesta máquina (Docker não está instalado); o servidor de produção foi verificado localmente com `ELO_ENV=production`.

## O que a hospedagem precisa oferecer

- Contêiner a partir do `Dockerfile` (Node 24) **ou** Node 24 com `npm ci --omit=dev` e `npx tsx server/index.ts`.
- **Uma única instância** (o culto em tempo real mantém os ouvintes em memória). Desligar escala automática horizontal.
- **Volume persistente** montado em `/data` (banco SQLite). Sem volume, os dados se perdem a cada implantação.
- **HTTPS** com domínio (próprio ou fornecido pela hospedagem) e suporte a conexões longas (Server-Sent Events). Tempo limite de inatividade acima de 30 s; o servidor envia sinal a cada 15 s.
- Variáveis de ambiente configuradas no painel (modelo em `.env.example`). Segredos (SMTP) ficam somente no painel da hospedagem.

Railway foi sugerido, mas não está confirmado. Qualquer provedor que atenda aos itens acima serve.

## Variáveis obrigatórias em produção

| Variável | Exemplo | Observação |
| --- | --- | --- |
| `ELO_ENV` | `production` | Ativa a validação estrita (já definido no Dockerfile). |
| `PUBLIC_BASE_URL` | `https://api.seudominio` | HTTPS obrigatório. |
| `DB_PATH` | `/data/elo.sqlite` | No volume persistente. |
| `MAIL_TRANSPORT` | `smtp` | Único transporte aceito em produção. |
| `SMTP_URL` | `smtps://usuario:senha@host:465` | Do provedor de e-mail escolhido. |
| `MAIL_FROM` | `Elo <acesso@seudominio>` | Domínio verificado no provedor (SPF/DKIM). |
| `TRUST_PROXY` | `1` | Atrás do proxy HTTPS da hospedagem. |
| `SUPPORT_EMAIL` | `suporte@seudominio` | Contato exibido em `/privacidade` (URL a informar às lojas). |

O servidor **não inicia** se algum item faltar ou se `DEMO_MODE=true`.

Opcionais: `ALLOWED_ORIGINS` (origens extras), `APPLE_APP_IDS` (`EQUIPE.identificador`), `ANDROID_PACKAGE`, `ANDROID_SHA256_CERT_FINGERPRINTS` (do certificado de assinatura do Google Play), `APP_STORE_URL`, `PLAY_STORE_URL`.

## Primeira igreja e primeira liderança

No terminal da hospedagem (com acesso ao volume):

```sh
npm run church:create -- --id minha-igreja --name "Nome da Igreja" --city "Cidade, UF" --admin-email pastor@igreja.org
```

O pastor entra no app com esse e-mail e recebe a administração. Não há criação pública de igrejas.

## Backup

```sh
DB_PATH=/data/elo.sqlite npm run db:backup -- /data/backups
```

Copie os arquivos para fora do servidor com acesso restrito (contêm dados pessoais). Agende conforme a política de retenção que o proprietário definir.

## Build dos apps apontando para a API

```sh
VITE_API_BASE_URL=https://api.seudominio \
VITE_PUBLIC_LINK_BASE=https://api.seudominio \
VITE_SUPPORT_EMAIL=suporte@seudominio \
ELO_CHANNEL=production \
npm run build:native
```

O build de produção é recusado sem API HTTPS, sem contato de suporte ou com a política de privacidade em rascunho (`src/shared/legal/privacy.json`). Para emulador com API local: `ELO_ALLOW_INSECURE_API=1 VITE_API_BASE_URL=http://10.0.2.2:4173 npm run build:native` (gera build de desenvolvimento com faixa visível).

## Verificação depois de implantar (a fazer)

1. `GET /api/health` → `{"ok":true,"demoMode":false,"env":"production"}`.
2. `POST /api/demo/sessions` → 404.
3. Login por e-mail recebendo o código real.
4. Dois aparelhos: publicação do culto percebida em até 2 s em rede estável.
5. Reinício do serviço preserva dados (volume).

## Painel web, cobrança e site de vendas
1. `SERVE_PANEL=true` publica o painel da liderança em `https://SEU_DOMINIO/app` (a imagem já inclui `dist`).
2. No Stripe (conta do proprietário): crie o produto e os preços recorrentes; copie os `price_...` para `BILLING_PLANS`.
3. Ative o portal do cliente no Stripe (cancelamento, troca de cartão, faturas).
4. Crie o webhook `https://SEU_DOMINIO/api/billing/webhook` com `checkout.session.completed` e `customer.subscription.created/updated/deleted`; copie o `whsec_...` para `STRIPE_WEBHOOK_SECRET`.
5. Teste primeiro com chaves `sk_test_` fora de produção (`ELO_ENV` diferente de `production`), usando o cartão de teste do Stripe.
6. A página inicial `/` passa a ser o site de vendas; os contatos aparecem em `/app/plataforma` para os e-mails de `PLATFORM_ADMIN_EMAILS`.

## Antes de lançar
- `npm run launch:check` (com as variáveis de produção) lista o que impede o lançamento e o que está pendente, sem acessar a rede.
- Lembretes do fim do teste: em produção, a API envia e-mail à administração 3 dias antes e no fim do teste (uma vez cada).
