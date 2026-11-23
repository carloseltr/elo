# Ficha das lojas — rascunho para revisão do proprietário

Textos e respostas preparados a partir do que o código faz hoje. Confirme cada item nos formulários vigentes da App Store Connect e do Google Play Console: os campos e as regras mudam.

## Identidade

- Nome: **Elo** (provisório; verificar disponibilidade nas duas lojas).
- Subtítulo (App Store, até 30 caracteres): “Culto, Bíblia e comunidade”.
- Categoria sugerida: Estilo de vida (alternativa: Referência).
- Idioma principal: português (Brasil).

## Descrição curta (Google Play, até 80 caracteres)

Acompanhe o culto ao vivo, leia a Bíblia e participe da sua igreja.

## Descrição

O Elo aproxima você da sua igreja durante o culto e ao longo da semana.

• Culto conectado: acompanhe em tempo real as passagens e os hinos escolhidos pela liderança, com código ou link do culto.
• Bíblia no bolso: leitura com fonte ajustável, também sem internet. Texto da Bíblia Livre (CC BY 4.0).
• Aprender: estudos, devocionais e planos de leitura publicados pela sua igreja, com o seu progresso.
• Meu espaço: notas, diário e favoritos privados. Só você vê.
• Oração: peça oração com privacidade. O pedido só vai à comunidade se você quiser e a equipe aprovar.
• Comunidade: avisos, grupos e eventos com inscrição.
• Para a liderança: conduza o culto pelo celular, publique conteúdos, aprove membros e distribua funções.

Cada igreja tem seu próprio espaço, e os dados de uma igreja não aparecem para outra. Entre com o seu e-mail e um código de acesso, sem senha. Você pode excluir sua conta dentro do app.

Palavras-chave (App Store, até 100 caracteres): `igreja,culto,bíblia,devocional,oração,estudo bíblico,comunidade,evangélica,harpa`

## Privacidade (App Store: “Privacidade do app”)

Dados coletados e vinculados à pessoa, **sem rastreamento**:

| Tipo | Dado | Finalidade |
| --- | --- | --- |
| Informações de contato | Endereço de e-mail | Funcionalidade do app (login) |
| Informações de contato | Nome | Funcionalidade do app |
| Conteúdo do usuário | Outro conteúdo do usuário (notas, diário, pedidos de oração, denúncias) | Funcionalidade do app |
| Informações sensíveis | Convicção religiosa (vínculo com igreja) | Funcionalidade do app |
| Identificadores | ID do usuário | Funcionalidade do app |

Não há publicidade, análise de uso de terceiros, localização, contatos, fotos nem dados financeiros.

## Segurança dos dados (Google Play)

- Coleta: e-mail, nome, ID do usuário, crenças religiosas, outro conteúdo gerado pelo usuário.
- Compartilhamento com terceiros: não (prestadores de hospedagem e e-mail atuam em nome do app).
- Criptografia em trânsito: sim (HTTPS).
- Exclusão: sim, dentro do app (Minha conta → Excluir minha conta). A Google Play também exige um **link na web** para pedir a exclusão: usar a página de suporte ou `/privacidade` com o e-mail de contato.
- Coleta obrigatória para usar recursos com conta; o culto e a Bíblia funcionam sem conta.

## Classificação etária

Responder aos questionários de cada loja. Pontos relevantes: há conteúdo gerado por usuários (pedidos de oração compartilhados, conteúdos publicados pela liderança) com moderação, denúncia e bloqueio; não há chat entre usuários, compras, apostas ou conteúdo adulto. A política para menores de idade é uma decisão sua (campo `POLITICA_MENORES` da política de privacidade).

## Notas para o revisor

1. Antes do envio, crie na API uma igreja de avaliação e o acesso do revisor:
   ```sh
   npm run church:create -- --id avaliacao --name "Igreja de Avaliação" --city "São Paulo, SP" --admin-email revisao@seudominio
   ```
   e configure `REVIEW_LOGIN_EMAIL=revisao@seudominio` e `REVIEW_LOGIN_CODE=<6 dígitos não sequenciais>` no servidor.
2. Texto sugerido para o campo de notas:

   > Entre com o e-mail revisao@seudominio e o código ######. Essa conta administra a “Igreja de Avaliação”. Para testar o culto ao vivo em um único aparelho: “Conduzir culto” → criar culto → selecionar uma passagem → “Publicar para a igreja” → “Abrir visão do fiel”. Para excluir a conta: ícone de conta → “Excluir minha conta”. Denúncia: em um pedido de oração compartilhado ou conteúdo da comunidade, “Denunciar”.

3. Não deixe a conta de avaliação ativa depois da aprovação, se não for necessária: remova `REVIEW_LOGIN_*` e reinicie a API.

## Materiais que faltam

Capturas de tela (iPhone 6,9" e 6,5", iPad se o app for marcado para iPad, telefone Android), ícone de 512 px para o Google Play (gerado em `public/icons/icon-512.png`, provisório), imagem de destaque 1024×500 do Google Play, URL de suporte e URL da política de privacidade.
