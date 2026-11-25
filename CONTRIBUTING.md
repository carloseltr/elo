# Como contribuir com o Elo

Obrigado pelo interesse. O Elo atende igrejas e lida com dados pessoais e religiosos: privacidade e isolamento entre igrejas vêm antes de qualquer recurso.

## Preparar o ambiente

Requer Node.js 24 e npm.

```sh
npm ci
npm run dev        # demonstração local em http://127.0.0.1:4173
```

## Antes de abrir um pull request

```sh
npm run typecheck
npm test
npm run build
npm run test:e2e                 # requer Google Chrome
ELO_E2E_PROD=1 npm run test:e2e
npm run test:e2e:native
```

- Inclua testes para regras de permissão, isolamento entre igrejas e privacidade sempre que alterá-las. Ocultar um botão não protege dados: a API deve verificar cada operação.
- Dados privados (notas, diário, pedidos de oração) não podem entrar em caches offline nem aparecer para outras pessoas.
- Não inclua dados reais de pessoas ou igrejas, credenciais ou textos sem licença de redistribuição confirmada (por exemplo, traduções bíblicas ou letras de hinos protegidas).
- Textos da interface em português do Brasil.
- Mensagens de commit no formato `tipo: descrição` (`feat`, `fix`, `docs`, `test`, `refactor`).

Ao contribuir, você concorda em licenciar sua contribuição sob a AGPL-3.0-or-later, a mesma licença do projeto.
