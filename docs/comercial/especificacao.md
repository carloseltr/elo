# Elo comercial — especificação

Data: 02/12/2026. Decisões do proprietário: **a igreja assina** (app gratuito para membros); **contratação e administração pelo site + painel web da liderança** (membros só nos apps das lojas); cobrança via **Stripe** (conta e contrato a cargo do proprietário); prioridade: **cadastro e entrada**.

## Etapa 1 — Cadastro e entrada (concluída)

1. **Conta da igreja.** Cada igreja passa a ter situação (`trial`, `active`, `past_due`, `suspended`, `canceled`), fim do período de teste e plano. Igrejas criadas pela plataforma (`church:create`) e as de demonstração são `active`.
2. **Cadastro autônomo.** Pessoa com conta cria a igreja e vira administradora; começa em teste de `TRIAL_DAYS` dias (padrão 14). Limite de 2 igrejas em teste por conta.
3. **Situação aplicada pela API.** Com teste vencido ou assinatura inativa, ações da liderança (conduzir culto, publicar, gerenciar membros, convites) respondem 402 com orientação para regularizar. Leitura e registros pessoais dos membros continuam funcionando.
4. **Convites.** A administração gera códigos/links de convite (`/convite/CODIGO`), com validade, limite de usos, aprovação automática opcional e revogação. O app abre o link, mostra a igreja e vincula a pessoa após o login.
5. **Diretório.** `/api/churches` deixa de listar todas as igrejas: mostra as marcadas como públicas (`listed`) e as da própria pessoa. Igrejas novas não são listadas.
6. **Plataforma.** E-mails em `PLATFORM_ADMIN_EMAILS` acessam a lista de igrejas (situação, teste, número de membros) e podem alterar situação/teste/listagem. A plataforma **não** lê dados internos das igrejas nem ganha papel de liderança.
7. **Boas-vindas sem igreja.** Sem igreja selecionada, o app mostra as entradas possíveis: código do culto, código de convite e login, em vez de telas vazias.

## Etapa 2 — Painel web e cobrança Stripe (código pronto; falta a conta Stripe)
- Painel: com `SERVE_PANEL=true`, a API de produção serve a interface em `/app`. Quem não é administração da igreja vê um aviso para usar o app.
- Planos em `BILLING_PLANS` (JSON); **nenhum preço foi definido** — o valor cobrado é o do `price_` criado no Stripe.
- `/app/assinatura`: checkout (assinatura) e portal do cliente do Stripe, somente para a administração, inclusive com teste vencido.
- Webhook `/api/billing/webhook`: assinatura HMAC conferida, tolerância de 5 min, eventos idempotentes. `active`/`trialing`→ativa; `past_due`→pendente (ainda liberada); `unpaid`/`paused`→suspensa; `canceled`→cancelada.
- Apps das lojas: sem compra e sem link para pagamento.
- Sem SDK: chamadas REST ao Stripe; testes com cliente simulado (`tests/billing.test.ts`). Nunca testado contra a API real do Stripe.

## Etapa 3 — Site de vendas (pronto)
`/` na API de produção: proposta, recursos, planos de `BILLING_PLANS`, botão de teste grátis (com painel) e formulário de interessados sem JavaScript (consentimento, campo isca, limite por IP). Contatos aparecem no console da plataforma (`/plataforma`), com marcação de atendido.

## Regras preservadas
Isolamento entre igrejas, verificação de permissão na API, privacidade de notas/diário/oração, seletor de perfis nunca fora do demo web.
