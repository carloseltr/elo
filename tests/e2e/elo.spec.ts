import { test, expect } from "@playwright/test";
test("visitor explores and follows publication from a separate operator client", async ({
  browser,
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Sua fé encontra companhia." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Acompanhar culto" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Culto de celebração" }),
  ).toBeVisible();
  const context = await browser.newContext();
  const operator = await context.newPage();
  await operator.goto("/");
  await operator
    .getByRole("button", { name: "Perfis de demonstração" })
    .click();
  await operator
    .getByRole("button", { name: "Pastor e administrador" })
    .click();
  await operator.goto("/painel/culto");
  await operator.getByRole("button", { name: "Selecionar Salmos 23" }).click();
  const publishedAt = Date.now();
  await operator
    .getByRole("button", { name: "Publicar para a igreja" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Salmos 23", exact: true }),
  ).toBeVisible();
  expect(Date.now() - publishedAt).toBeLessThan(2000);
  await context.close();
});
test("member saves personal note, completes reading and joins an event", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Perfis de demonstração" }).click();
  await page.getByRole("button", { name: "Fiel · Lucas" }).click();
  await page.goto("/meu-espaco");
  await page.getByRole("button", { name: "Nova anotação" }).click();
  await page.getByLabel("Título").fill("Aprendizado do culto");
  await page
    .getByLabel("Seu texto")
    .fill("Quero cultivar a oração todos os dias.");
  await page.getByRole("button", { name: "Salvar anotação" }).click();
  await expect(page.getByText("Aprendizado do culto")).toBeVisible();
  await page.goto("/aprender/plano-recomecar");
  await page.getByRole("button", { name: "Concluir leitura" }).click();
  await expect(
    page.getByRole("button", { name: "Leitura concluída" }),
  ).toBeVisible();
  await page.goto("/comunidade/evento-encontro");
  await page.getByRole("button", { name: "Quero participar" }).click();
  await expect(
    page.getByRole("button", { name: "Cancelar minha inscrição" }),
  ).toBeVisible();
});
test("mobile navigation and privacy after logout", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 360);
  await page.getByRole("button", { name: "Perfis de demonstração" }).click();
  await page.getByRole("button", { name: "Fiel · Lucas" }).click();
  await page.goto("/meu-espaco");
  await page.getByRole("button", { name: "Sair do perfil" }).click();
  await expect(page.getByText("Aprendizado do culto")).toHaveCount(0);
});
test("offline logout immediately hides private notes", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Perfis de demonstração" }).click();
  await page.getByRole("button", { name: "Fiel · Lucas" }).click();
  await expect(
    page.getByRole("button", { name: "Sair do perfil" }),
  ).toBeVisible();
  await page.request.post("/api/me/notes", {
    data: {
      title: "Nota confidencial offline",
      body: "Não deve ficar visível após sair.",
    },
  });
  await page.goto("/meu-espaco");
  await expect(page.getByText("Nota confidencial offline")).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("button", { name: "Sair do perfil" }).click();
  await expect(page.getByText("Nota confidencial offline")).toHaveCount(0);
  await context.setOffline(false);
});
test("leadership publishes a study and approves a new member", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Perfis de demonstração" }).click();
  await page.getByRole("button", { name: "Pastor e administrador" }).click();
  await expect(
    page.getByRole("button", { name: "Sair do perfil" }),
  ).toBeVisible();
  await page.goto("/painel");
  await page.getByRole("button", { name: "Criar estudos" }).click();
  await page
    .getByLabel("Título", { exact: true })
    .fill("Ensinamento sobre o cuidado");
  await page
    .getByLabel("Descrição ou conteúdo")
    .fill("Uma reflexão original sobre servir ao próximo durante a semana.");
  await page.getByRole("button", { name: "Salvar conteúdo" }).click();
  await expect(
    page.getByRole("heading", { name: "Ensinamento sobre o cuidado" }),
  ).toBeVisible();
  const context = await browser.newContext(),
    guest = await context.newPage();
  await guest.goto("/");
  await guest.getByRole("button", { name: "Perfis de demonstração" }).click();
  await guest.getByRole("button", { name: "Novo participante" }).click();
  await expect(
    guest.getByRole("button", { name: "Sair do perfil" }),
  ).toBeVisible();
  await guest.request.post("/api/churches/esperanca/membership");
  await page.reload();
  await page.getByRole("button", { name: "Membros", exact: true }).click();
  const row = page
    .locator(".member-row")
    .filter({ hasText: "Visitante de exemplo" });
  await row.getByRole("button", { name: "Gerenciar acesso" }).click();
  await page.getByLabel("Vínculo com a igreja").selectOption("approved");
  await page.getByLabel("Membro", { exact: true }).check();
  await page.getByRole("button", { name: "Salvar permissões" }).click();
  await expect(row.getByText("Aprovado", { exact: true })).toBeVisible();
  await context.close();
});
test("member sends prayer privately and leadership sees consent boundaries", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Perfis de demonstração" }).click();
  await page.getByRole("button", { name: "Fiel · Lucas" }).click();
  await page.goto("/oracao");
  await page.getByRole("button", { name: "Pedir oração", exact: true }).click();
  await page
    .getByLabel("Como podemos orar por você?")
    .fill("Pedido fictício para caminhar com mais sabedoria.");
  await page.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(
    page.getByText("Pedido fictício para caminhar com mais sabedoria."),
  ).toBeVisible();
  await expect(page.getByText("Privado · equipe de oração")).toBeVisible();
  await page.getByRole("button", { name: "Perfis de demonstração" }).click();
  await page.getByRole("button", { name: "Equipe de mídia" }).click();
  await expect(
    page.getByText("Pedido fictício para caminhar com mais sabedoria."),
  ).toHaveCount(0);
});
test("production PWA reads cached public scripture without network", async ({
  page,
  context,
}) => {
  test.skip(
    !process.env.ELO_E2E_PROD,
    "Service worker is enabled in the production build only.",
  );
  await page.goto("/biblia?item=joao-15-5");
  await expect(
    page.getByRole("heading", { name: "João 15:5", exact: true }),
  ).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "João 15:5", exact: true }),
  ).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "João 15:5", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Sem conexão. Leituras públicas já armazenadas continuam disponíveis. Conecte-se para salvar alterações.",
    ),
  ).toBeVisible();
  await context.setOffline(false);
});
test("navigation starts the next page at the top", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => window.scrollTo(0, 500));
  await page
    .getByRole("link", { name: /O que significa permanecer em Jesus/ })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "O que significa permanecer em Jesus?",
      level: 1,
    }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/aprender\/estudo-permanecer/);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
test("reader font adjustment works on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/biblia?item=joao-15-5");
  await expect(
    page.getByRole("heading", { name: "João 15:5", exact: true }),
  ).toBeVisible();
  const before = await page
    .locator(".scripture-text")
    .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  await page.getByRole("button", { name: "Aumentar fonte" }).click();
  const after = await page
    .locator(".scripture-text")
    .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(after).toBeGreaterThan(before);
});
test("worship reconnects to the current snapshot after missing publications", async ({
  page,
  browser,
}) => {
  await page.goto("/culto/ELO123");
  await expect(page.getByText("Conectado à igreja")).toBeVisible();
  const operator = await browser.newContext();
  await operator.request.post("http://127.0.0.1:4174/api/demo/sessions", {
    data: { profile: "admin" },
  });
  await page.context().setOffline(true);
  for (const [index, itemId] of [
    "joao-15-5",
    "salmos-23",
    "mateus-6",
  ].entries()) {
    const state = await (
      await operator.request.get(
        "http://127.0.0.1:4174/api/worship/culto-esperanca",
      )
    ).json();
    await operator.request.post(
      "http://127.0.0.1:4174/api/worship/culto-esperanca/publish",
      {
        data: {
          expectedSequence: state.sequence,
          requestId: "reconnect-" + index,
          item: { id: itemId },
        },
      },
    );
  }
  await page.context().setOffline(false);
  await expect(
    page.getByRole("heading", { name: "Mateus 6", exact: true }),
  ).toBeVisible({ timeout: 10000 });
  await operator.close();
});
test("switching profile updates private data in another tab sharing cookies", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Perfis de demonstração" }).click();
  await page.getByRole("button", { name: "Fiel · Lucas" }).click();
  await expect(
    page.getByRole("button", { name: "Sair do perfil" }),
  ).toBeVisible();
  await page.request.post("/api/me/notes", {
    data: {
      title: "Registro pessoal entre abas",
      body: "Não mostrar em outro perfil.",
    },
  });
  const other = await context.newPage();
  await other.goto("/meu-espaco");
  await expect(other.getByText("Registro pessoal entre abas")).toBeVisible();
  await page.getByRole("button", { name: "Perfis de demonstração" }).click();
  await page.getByRole("button", { name: "Equipe de mídia" }).click();
  await expect(other.getByText("Registro pessoal entre abas")).toHaveCount(0);
});
test("church switch leaves details from the previous community", async ({
  page,
}) => {
  await page.goto("/comunidade/evento-encontro");
  await expect(
    page.getByRole("heading", { name: "Encontro de jovens" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "CE Comunidade Esperança Minha igreja" })
    .click();
  await page.getByRole("button", { name: /IC Igreja do Caminho/ }).click();
  await expect(
    page.getByRole("heading", { name: "Encontro de jovens" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Sua fé encontra companhia." }),
  ).toBeVisible();
});
test("library returns to the exact worship session originally joined", async ({
  page,
  context,
}) => {
  await context.request.post("http://127.0.0.1:4174/api/demo/sessions", {
    data: { profile: "admin" },
  });
  const created = await (
    await context.request.post(
      "http://127.0.0.1:4174/api/churches/esperanca/worship",
      { data: { title: "Encontro especial para acompanhar" } },
    )
  ).json();
  await page.goto("/culto/" + created.code);
  await expect(
    page.getByRole("heading", { name: "Encontro especial para acompanhar" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Consultar outra passagem" }).click();
  await page.getByRole("link", { name: "Voltar ao culto ao vivo" }).click();
  await expect(
    page.getByRole("heading", { name: "Encontro especial para acompanhar" }),
  ).toBeVisible();
});
test("live note keeps the passage captured when the editor opened", async ({
  page,
  context,
}) => {
  await context.request.post("http://127.0.0.1:4174/api/demo/sessions", {
    data: { profile: "admin" },
  });
  let state = await (
    await context.request.get(
      "http://127.0.0.1:4174/api/worship/culto-esperanca",
    )
  ).json();
  await context.request.post(
    "http://127.0.0.1:4174/api/worship/culto-esperanca/publish",
    {
      data: {
        expectedSequence: state.sequence,
        requestId: "note-before",
        item: { id: "joao-15-5" },
      },
    },
  );
  await page.goto("/culto/ELO123");
  await expect(page.getByRole("heading", { name: "João 15:5" })).toBeVisible();
  await page.getByRole("button", { name: "Fazer anotação" }).click();
  await page
    .getByLabel("Seu texto")
    .fill("Anotação da videira antes da atualização.");
  state = await (
    await context.request.get(
      "http://127.0.0.1:4174/api/worship/culto-esperanca",
    )
  ).json();
  await context.request.post(
    "http://127.0.0.1:4174/api/worship/culto-esperanca/publish",
    {
      data: {
        expectedSequence: state.sequence,
        requestId: "note-after",
        item: { id: "salmos-23" },
      },
    },
  );
  await expect(
    page.getByRole("heading", { name: "Salmos 23", exact: true }),
  ).toBeAttached();
  await page.getByRole("button", { name: "Salvar anotação" }).click();
  const notes = await (
    await context.request.get("http://127.0.0.1:4174/api/me/notes")
  ).json();
  expect(
    notes.find(
      (n: { body: string }) =>
        n.body === "Anotação da videira antes da atualização.",
    ).reference,
  ).toBe("João 15:5");
});
test("saved hymn opens as an exact hymn item", async ({ page, context }) => {
  await context.request.post("http://127.0.0.1:4174/api/demo/sessions", {
    data: { profile: "member" },
  });
  await page.goto("/biblia?item=harpa-1");
  await expect(
    page.getByRole("heading", { name: "Harpa 1 · Chuvas de graça" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Salvar referência" }).click();
  await expect(page.getByRole("status")).toContainText("Referência salva");
  await page.goto("/meu-espaco");
  await page.getByRole("button", { name: "Favoritos", exact: true }).click();
  await page.getByRole("link", { name: "Consultar na biblioteca" }).click();
  await expect(page).toHaveURL(/\/biblia/);
  await expect(page.locator(".reader h2")).toHaveText(
    "Harpa 1 · Chuvas de graça",
  );
});
test("plan resumes at the next unfinished day", async ({ page, context }) => {
  await context.request.post("http://127.0.0.1:4174/api/demo/sessions", {
    data: { profile: "member" },
  });
  await context.request.post("http://127.0.0.1:4174/api/me/progress", {
    data: { planId: "plano-recomecar", day: 1, completed: true },
  });
  await page.goto("/aprender/plano-recomecar");
  await expect(
    page.getByRole("heading", { name: "Confiar", exact: true }),
  ).toBeVisible();
});
test("passage study links filter to the chapter being read", async ({
  page,
}) => {
  await page.goto("/biblia?item=joao-15-5");
  await expect(page.getByRole("heading", { name: "João 15:5" })).toBeVisible();
  await page.getByRole("link", { name: "Entender a passagem" }).click();
  await expect(
    page.getByRole("heading", { name: "O que significa permanecer em Jesus?" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Comece o dia com presença" }),
  ).toHaveCount(0);
});
test("home plan summary uses the actual number of reading days", async ({
  page,
  context,
}) => {
  await context.request.post("http://127.0.0.1:4174/api/demo/sessions", {
    data: { profile: "admin" },
  });
  await context.request.post(
    "http://127.0.0.1:4174/api/churches/esperanca/plans",
    {
      data: {
        title: "Plano de dois dias",
        body: "Uma sequência de dois encontros.",
        status: "published",
        days: [
          {
            title: "Dia um",
            body: "Reflexão do primeiro dia.",
            reference: "João 15",
          },
          {
            title: "Dia dois",
            body: "Reflexão do segundo dia.",
            reference: "Salmos 23",
          },
        ],
      },
    },
  );
  await page.goto("/");
  await expect(page.locator(".plan-card")).toContainText(
    "2 dias · No seu ritmo",
  );
});
test("member reports church content and leadership removes it", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Perfis de demonstração" }).click();
  await page.getByRole("button", { name: "Fiel · Lucas" }).click();
  await page.goto("/comunidade/evento-estudo");
  await page.getByRole("button", { name: "Denunciar conteúdo" }).click();
  await page.getByLabel("Propaganda ou spam").check();
  await page.getByRole("button", { name: "Enviar denúncia" }).click();
  await expect(
    page.getByText("Denúncia enviada. A liderança vai analisar."),
  ).toBeVisible();
  const context = await browser.newContext();
  const admin = await context.newPage();
  await admin.goto("/");
  await admin.getByRole("button", { name: "Perfis de demonstração" }).click();
  await admin.getByRole("button", { name: "Pastor e administrador" }).click();
  await admin.goto("/painel");
  await admin.getByRole("button", { name: "Denúncias" }).click();
  await expect(admin.getByText("Bíblia à mesa")).toBeVisible();
  await admin.getByRole("button", { name: "Retirar da comunidade" }).click();
  await expect(
    admin.getByText("Conteúdo retirado da comunidade."),
  ).toBeVisible();
  await expect(admin.getByText("Nenhuma denúncia aberta.")).toBeVisible();
  await context.close();
});
