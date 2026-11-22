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
| Política de privacidade (URL pública) e contato de suporte | Exigidos pelas duas lojas | Texto do proprietário |
| Ícone 1024×1024 e telas de abertura | O ícone atual é 512 px e os projetos ainda usam o ícone padrão do Capacitor | Arte do proprietário |

## Já preparado no código

- Interface e catálogo bíblico dentro do pacote; sem carregamento de site remoto.
- Sem perfis de demonstração nos builds dos apps.
- Login por e-mail com código; sem login social (evita a exigência de “Entrar com a Apple”; reavaliar se login social for adicionado).
- Exclusão de conta dentro do app (Minha conta → Excluir minha conta).
- Token de sessão no Keychain/Keystore; backup automático do Android desativado.
- `ITSAppUsesNonExemptEncryption=false` (apenas HTTPS padrão) — confirmar na submissão.
- Associação de domínio (`/.well-known/...`) gerada pela API quando configurada.

## Passos depois de desbloquear

1. Definir identificador e nome; ajustar `ELO_APP_ID`/projetos nativos antes do primeiro envio.
2. Gerar ícones e telas de abertura (por exemplo `@capacitor/assets` a partir de arte 1024 px).
3. iOS: equipe de assinatura no Xcode; capacidade **Associated Domains** com `applinks:<domínio>`; preencher `APPLE_APP_IDS` na API.
4. Android: `intent-filter` com `android:autoVerify="true"` para `https://<domínio>/culto`; impressão digital do certificado de assinatura do Play em `ANDROID_SHA256_CERT_FINGERPRINTS`.
5. Testar em simulador/emulador e aparelhos físicos: rede fraca, retomada, culto em dois aparelhos, logout offline, exclusão de conta.
6. Preencher questionários de privacidade (App Privacy / Data safety): e-mail, nome, conteúdo criado pelo usuário; sem rastreamento nem anúncios.
7. TestFlight e faixa de testes do Google Play; depois, envio para análise.

## Riscos de análise

- Apple 4.2 (funcionalidade mínima): reduzido por recursos reais (culto ao vivo, Bíblia offline, notas, comunidade), mas não eliminado.
- Conteúdo gerado por usuários (pedidos de oração, grupos): as lojas podem exigir meios de denúncia/bloqueio além da moderação já existente. Verificar as diretrizes vigentes antes do envio.
- Aprovação e prazos dependem das lojas; não há data garantida.
