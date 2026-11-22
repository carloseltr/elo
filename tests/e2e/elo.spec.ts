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
    page.getByRole("heading", { name: "O que significa permanecer em Jesus?" }),
  ).toBeVisible();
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
