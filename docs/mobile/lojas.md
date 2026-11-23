# App Store e Google Play — o que falta

Status: **nenhum binário foi compilado, assinado ou enviado.** Os projetos `ios/` e `android/` foram gerados pelo Capacitor 8.6.0 e recebem a interface com `npm run build:native`.

## Bloqueios concretos (dependem do proprietário)

| Item | Por quê | Quem |
| --- | --- | --- |
| Xcode (Mac App Store) | Compilar, assinar e testar no simulador iOS | Instalação local (download grande) |
| Android Studio + JDK 21 | Compilar e testar no emulador Android | Instalação local |
| Apple Developer Program | Assinatura, TestFlight, App Store Connect (anuidade) | Conta do proprietário |
| Google Play Console | Publicação Android (taxa única). Contas pessoais novas exigem teste fechado antes da produção — confirmar regra vigente | Conta do proprietário |
| Hospedagem HTTPS + volume | API online | Contratação do proprietário |
| Provedor SMTP + domínio de envio | Códigos de acesso por e-mail | Contratação do proprietário |
| Identificador definitivo do app | Fica permanente após o primeiro envio. Provisório: `app.elo.igreja` | Decisão do proprietário |
| Nome definitivo | “Elo” é provisório; verificar disponibilidade nas lojas | Decisão do proprietário |
| Política de privacidade e contato de suporte | Rascunho pronto em `src/shared/legal/privacy.json` (app e `/privacidade`). Falta: responsável, prestadores, prazo de backup, regra para menores, aprovação e revisão jurídica (há dado sensível: convicção religiosa). O build de produção é recusado enquanto estiver em rascunho | Proprietário (idealmente com advogado) |
| Arte definitiva (opcional) | Ícones e telas de abertura **provisórios** já gerados a partir da marca (`npm run native:assets`); substituir se houver arte final | Decisão do proprietário |

## Já preparado no código

- Interface e catálogo bíblico dentro do pacote; sem carregamento de site remoto.
- Sem perfis de demonstração nos builds dos apps.
- Login por e-mail com código; sem login social (evita a exigência de “Entrar com a Apple”; reavaliar se login social for adicionado).
- Exclusão de conta dentro do app (Minha conta → Excluir minha conta).
- Token de sessão no Keychain/Keystore; backup automático do Android desativado.
- `ITSAppUsesNonExemptEncryption=false` (apenas HTTPS padrão) — confirmar na submissão.
- Associação de domínio (`/.well-known/...`) gerada pela API quando configurada; `npm run native:configure -- --links <domínio>` configura Android (App Links) e iOS (Associated Domains).
- `npm run native:configure -- --app-id <identificador>` aplica o identificador definitivo.
- Conteúdo gerado por usuários: denúncia (sem identificar quem denuncia), retirada pela moderação, ocultar pedidos de uma pessoa, remoção de membros pela administração.
- Conta de avaliação para o revisor (`REVIEW_LOGIN_EMAIL`/`REVIEW_LOGIN_CODE`).
- Ícones e telas de abertura provisórios da marca, ícone iOS de 1024 px sem transparência.
- Textos da ficha, respostas de privacidade e notas ao revisor: `ficha-das-lojas.md`.

## Passos depois de desbloquear

1. Definir identificador e nome; `npm run native:configure -- --app-id ...` e `ELO_APP_ID` nos builds.
2. Se houver arte definitiva, adaptar `scripts/generate-native-assets.mjs` e rodar `npm run native:assets`.
3. Com o domínio: `npm run native:configure -- --links <domínio>`. iOS: equipe de assinatura no Xcode e capacidade Associated Domains no Apple Developer; `APPLE_APP_IDS` na API.
4. Android: impressão digital do certificado de assinatura do Play em `ANDROID_SHA256_CERT_FINGERPRINTS`.
5. Testar em simulador/emulador e aparelhos físicos: rede fraca, retomada, culto em dois aparelhos, logout offline, exclusão de conta.
6. Preencher questionários de privacidade (App Privacy / Data safety): e-mail, nome, conteúdo criado pelo usuário; sem rastreamento nem anúncios.
7. TestFlight e faixa de testes do Google Play; depois, envio para análise.

## Riscos de análise

- Apple 4.2 (funcionalidade mínima): reduzido por recursos reais (culto ao vivo, Bíblia offline, notas, comunidade), mas não eliminado.
- Conteúdo gerado por usuários: denúncia, bloqueio e moderação já existem; confirmar nas diretrizes vigentes se o prazo de resposta e o contato publicado atendem.
- Aprovação e prazos dependem das lojas; não há data garantida.
