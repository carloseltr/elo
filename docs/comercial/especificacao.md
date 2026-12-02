# Elo comercial — especificação

Data: 02/12/2026. Decisões do proprietário: **a igreja assina** (app gratuito para membros); **contratação e administração pelo site + painel web da liderança** (membros só nos apps das lojas); cobrança via **Stripe** (conta e contrato a cargo do proprietário); prioridade: **cadastro e entrada**.

## Etapa 1 — Cadastro e entrada (em construção)

1. **Conta da igreja.** Cada igreja passa a ter situação (`trial`, `active`, `past_due`, `suspended`, `canceled`), fim do período de teste e plano. Igrejas criadas pela plataforma (`church:create`) e as de demonstração são `active`.
2. **Cadastro autônomo.** Pessoa com conta cria a igreja e vira administradora; começa em teste de `TRIAL_DAYS` dias (padrão 14). Limite de 2 igrejas em teste por conta.
3. **Situação aplicada pela API.** Com teste vencido ou assinatura inativa, ações da liderança (conduzir culto, publicar, gerenciar membros, convites) respondem 402 com orientação para regularizar. Leitura e registros pessoais dos membros continuam funcionando.
4. **Convites.** A administração gera códigos/links de convite (`/convite/CODIGO`), com validade, limite de usos, aprovação automática opcional e revogação. O app abre o link, mostra a igreja e vincula a pessoa após o login.
5. **Diretório.** `/api/churches` deixa de listar todas as igrejas: mostra as marcadas como públicas (`listed`) e as da própria pessoa. Igrejas novas não são listadas.
6. **Plataforma.** E-mails em `PLATFORM_ADMIN_EMAILS` acessam a lista de igrejas (situação, teste, número de membros) e podem alterar situação/teste/listagem. A plataforma **não** lê dados internos das igrejas nem ganha papel de liderança.
7. **Boas-vindas sem igreja.** Sem igreja selecionada, o app mostra as entradas possíveis: código do culto, código de convite e login, em vez de telas vazias.

## Etapa 2 — Painel web e cobrança Stripe
Build `panel` da interface servido pela API (somente liderança e cadastro de igreja); checkout e portal do cliente do Stripe; webhooks atualizam a situação; nada de compra dentro dos apps. Requer conta Stripe e chaves configuradas pelo proprietário.

## Etapa 3 — Site de vendas
Página pública com proposta, planos e captação de interessados.

## Regras preservadas
Isolamento entre igrejas, verificação de permissão na API, privacidade de notas/diário/oração, seletor de perfis nunca fora do demo web.
