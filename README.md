# Elo · Fé que nos aproxima

Aplicativo de código aberto para igrejas evangélicas: culto conectado em tempo real, Bíblia, estudos e planos de leitura, notas privadas, oração com consentimento e moderação, comunidade e administração por igreja, com permissões e isolamento entre igrejas.

- **Interface:** React + TypeScript (Vite), empacotada com Capacitor para iOS e Android.
- **API:** Express em Node.js 24, SQLite e Server-Sent Events.
- **Estado:** funcional como demonstração local e preparado para as lojas, mas **ainda não publicado nas lojas nem implantado em produção** (veja `docs/mobile/`).

Este repositório traz uma demonstração com igrejas e perfis fictícios. O modo de demonstração permite escolher perfis conhecidos e não serve como autenticação pública. Os builds dos apps usam entrada por e-mail com código.

## Executar

Requer Node.js 24 e npm. Na pasta do projeto:

```sh
npm ci
npm run db:seed
npm run dev
```

Abra http://127.0.0.1:4173. O servidor só escuta a interface local. A primeira execução prepara os dados de demonstração sem apagar registros existentes. O banco fica em `data/elo.sqlite` e não faz parte do pacote de código.

Para testar a instalação PWA e a leitura offline, use a versão compilada:

```sh
npm run build
npm run start:demo
```

Pare o servidor anterior com Control+C antes de iniciar outro na mesma porta. A instalação depende do navegador; quando disponível aparece “Instalar Elo”. Em alguns navegadores, use a opção de adicionar à tela inicial. A instalação em celulares fora de localhost exige hospedagem HTTPS.

## Apps iOS e Android (em preparação)

O Elo será distribuído somente pela App Store e pelo Google Play. Os projetos Capacitor ficam em `ios/` e `android/`; a interface e o catálogo bíblico vão dentro do pacote e falam com a API online por HTTPS. Os builds dos apps nunca exibem perfis de demonstração e usam entrada por e-mail com código.

```sh
VITE_API_BASE_URL=https://sua-api ELO_CHANNEL=production npm run build:native
npm run cap:open:ios      # requer Xcode
npm run cap:open:android  # requer Android Studio e JDK
```

Ainda não há binários assinados nem publicação. Pendências e decisões: `docs/mobile/lojas.md`. Implantação da API: `docs/mobile/implantacao.md`. Progresso: `docs/mobile/PROGRESSO.md`.

## Roteiro de demonstração

1. Abra o aplicativo como visitante e entre em “Culto ao vivo”. Código inicial: **ELO123**.
2. Em uma janela anônima independente, use “Perfis de demonstração” e escolha **Pastor e administrador**.
3. Abra “Conduzir culto”, selecione **Salmos 23**, confira a prévia e clique em **Publicar para a igreja**.
4. Observe a passagem na primeira janela. Cada perfil usa uma sessão de servidor; duas abas comuns do mesmo navegador compartilham cookies, portanto use janela anônima ou outro navegador para demonstrar perfis diferentes.
5. Prepare um roteiro adicionando referências. A inclusão no roteiro não publica o item.
6. Como **Fiel · Lucas**, salve uma anotação, visite o plano em “Aprender”, conclua um dia e faça uma inscrição em “Comunidade”.
7. Em “Oração”, envie um pedido. Ele é privado por padrão. A publicação à comunidade exige a opção de compartilhar e a aprovação da equipe de oração.
8. Como pastor, publique estudos e avisos, crie grupos e eventos, organize equipes e ministérios e aprove vínculos em “Administrar igreja”.
9. O perfil **Novo participante** solicita vínculo em “Minha igreja”. O perfil **Outra igreja · Ana** permite verificar a separação entre comunidades.

O QR Code aponta para o endereço aberto no navegador. Um endereço `127.0.0.1` ou `localhost` não pode ser usado pelo celular de outra pessoa para acessar este computador. Não habilitamos exposição externa automaticamente.

## O que está incluído

- Culto com envio real de estado por Server-Sent Events, snapshot inicial e recuperação após reconexão.
- Um operador por sessão; tomada de controle explícita, sequência crescente e publicação idempotente.
- Roteiro de passagens e referências de hinos, código e QR Code por sessão.
- Leitura, favoritos, notas privadas, diário, estudos, devocionais e planos com progresso.
- Avisos, grupos, agenda, inscrição/cancelamento, equipes, ministérios e membros.
- Papéis e aprovação de vínculos aplicados pela API; isolamento de dados entre igrejas.
- Oração privada por padrão, consentimento para compartilhar e moderação por equipe autorizada.
- Interface responsiva, tema claro/escuro, fonte ajustável e instalação PWA.
- Cache offline exclusivamente de shell, recursos estáticos e catálogo público. APIs privadas e culto não são armazenados no service worker.

## Limites da demonstração

- `DEMO_MODE` vem desligado por padrão; `npm run dev` e `npm run start:demo` o ativam explicitamente. O servidor recusa iniciar com `ELO_ENV=production` e `DEMO_MODE=true`. Os perfis conhecidos deliberadamente permitem explorar funções de exemplo.
- Sem cadastro público, recuperação de senha ou autenticação para igrejas reais. `DEMO_MODE=false` desabilita a seleção de perfis, mas não configura por si só um provedor de identidade.
- Catálogo bíblico parcial, com 6 capítulos: João 3 e 15, Salmos 23 e 46, Mateus 6 e Tiago 1.
- Cinco referências da Harpa, sem letras. Não representa hinário completo.
- Sem chat, finanças, doações, vídeo, projeção dedicada, IA teológica ou publicação em lojas.
- Não há teste de carga de uma igreja grande. A arquitetura local demonstra o fluxo; a escala de produção exige hospedagem, identidade e operação próprias.
- Conteúdo privado exige conexão para carregar/salvar. O texto digitado continua na tela em uma tentativa offline; não é salvo como rascunho persistente.
- Ao sair offline, o aplicativo esconde os dados pessoais e registra a necessidade de revogar a sessão ao reconectar. A revogação do servidor requer rede.

## Verificar

```sh
npm run typecheck
npm test
npm run build
npm run test:e2e
ELO_E2E_PROD=1 npm run test:e2e
npm run test:e2e:native
```

O último comando compila a interface como app, serve-a em outra origem e a conecta à API por CORS e token, como no Capacitor.

Os testes de navegador usam o Google Chrome instalado (`channel: chrome`) e uma API local na porta 4174. Cada execução tem seu próprio banco de dados. O último comando usa a compilação de produção para testar o service worker e a leitura sem rede. O teste de latência compara publicação e exibição em dois contextos no computador local; não constitui garantia de latência na internet.

## Organização

`src/features/` contém as experiências do fiel e da liderança. `server/` contém autenticação demonstrativa, autorização, repositórios e API. `server/schema.sql` inicializa somente o banco local desta demonstração. `tests/` verifica comportamento da API e `tests/e2e/` usa o aplicativo completo. `public/sw.js` guarda apenas conteúdo público.

## Créditos

Todas as Escrituras em português citadas são da **Bíblia Livre (BLIVRE)**, © 2018 Diego Santos, Mario Sérgio e Marco Teles, versão de fevereiro de 2018. Licença **Creative Commons Atribuição 4.0**. A marcação USFM foi removida, preservando as palavras e os espaços do texto.

- Fonte/licença: https://ebible.org/porbr2018/copyright.htm
- Tradução: https://sites.google.com/site/biblialivre/
- Licença: https://creativecommons.org/licenses/by/4.0/
- Arquivo-fonte: https://ebible.org/Scriptures/porbr2018_usfm.zip
- Registro da seleção: `src/shared/catalog/licenses.json`

O script opcional `scripts/import-catalog.py` permite reconstruir a seleção a partir do arquivo USFM. Não é necessário executá-lo para usar o aplicativo.

Estudos e devocionais são comentários originais de demonstração. Não constituem o texto bíblico. Foto do culto: https://images.unsplash.com/photo-1507692049790-de58290a4334 (Unsplash). Fontes locais: DM Sans e Lora, distribuídas pelos pacotes Fontsource com suas respectivas licenças. Ícones: Lucide.

## Contribuir

Contribuições são bem-vindas. Leia `CONTRIBUTING.md`. Para relatar falhas de segurança, siga `SECURITY.md` e não abra uma issue pública.

## Licença

Código sob a **GNU Affero General Public License v3.0 ou posterior** (`LICENSE`). Quem oferecer uma versão modificada do Elo como serviço em rede precisa disponibilizar o código-fonte correspondente aos usuários desse serviço. Textos bíblicos, fontes, ícones e imagem seguem suas próprias licenças, listadas em `THIRD_PARTY_NOTICES.md`.

