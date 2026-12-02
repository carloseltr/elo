import { test, expect, type Page } from "@playwright/test";
import { readFileSync, existsSync } from "node:fs";

const outbox = () => process.env.ELO_E2E_OUTBOX!;
async function latestCode(email: string) {
  await expect
    .poll(() =>
      existsSync(outbox())
        ? readFileSync(outbox(), "utf8").includes(email)
        : false,
    )
    .toBe(true);
  const lines = readFileSync(outbox(), "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l));
  return /(\d{6})/.exec(lines.filter((m) => m.to === email).at(-1).text)![1];
}
async function signIn(page: Page, email: string, name: string) {
  await page.getByRole("button", { name: "Entrar na conta" }).click();
  await page.getByLabel("Seu e-mail").fill(email);
  await page.getByRole("button", { name: "Receber código" }).click();
  await page.getByLabel("Código de acesso").fill(await latestCode(email));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByLabel("Nome de exibição").fill(name);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Conta pronta.")).toBeVisible();
}

test("app build never offers demo profiles, even against a demo server", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText(/Build de desenvolvimento/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Perfis de demonstração" }),
  ).toHaveCount(0);
  await expect(page.getByText("Demonstração interativa")).toHaveCount(0);
});

test("signs in by email code across origins and keeps the session after relaunch", async ({
  page,
}) => {
  await page.goto("/");
  await signIn(page, "joana@exemplo.org", "Joana");
  expect(await page.evaluate(() => document.cookie)).toBe("");
  await page.reload();
  await page.getByRole("button", { name: "Minha conta", exact: true }).click();
  await expect(page.getByText("joana@exemplo.org")).toBeVisible();
  await page.getByRole("button", { name: "Sair deste aparelho" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Entrar na conta" }),
  ).toBeVisible();
});

test("follows a live worship published by the API from another origin", async ({
  page,
  request,
}) => {
  await page.goto("/culto/ELO123");
  await expect(
    page.getByRole("heading", { name: "Culto de celebração" }),
  ).toBeVisible();
  // Operador publica pela API (sessão demo com cookie, mesma origem da API).
  const api = "http://127.0.0.1:4176/api";
  await request.post(api + "/demo/sessions", { data: { profile: "admin" } });
  const state = await (
    await request.get(api + "/worship/by-code/ELO123")
  ).json();
  if (state.operatorId !== "admin")
    await request.post(api + `/worship/${state.id}/claim`);
  const current = await (
    await request.get(api + "/worship/by-code/ELO123")
  ).json();
  const published = await request.post(api + `/worship/${current.id}/publish`, {
    data: {
      expectedSequence: current.sequence,
      requestId: "native-e2e",
      item: { id: "salmos-23-1" },
    },
  });
  expect(published.ok()).toBe(true);
  await expect(
    page.getByRole("heading", { name: /Salmos 23/ }).first(),
  ).toBeVisible();
});

test("reads the bundled Bible without network", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByText("Comunidade Esperança").first()).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("link", { name: "Bíblia e Harpa" }).first().click();
  await page.getByRole("button", { name: "João 15:5" }).click();
  await expect(page.getByText(/Eu sou a videira/).first()).toBeVisible();
  await context.setOffline(false);
});

test("deletes the account from inside the app", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "apagar@exemplo.org", "Pedro");
  await page.getByRole("button", { name: "Minha conta", exact: true }).click();
  await page.getByRole("button", { name: "Excluir minha conta" }).click();
  await page
    .getByRole("button", { name: "Excluir conta definitivamente" })
    .click();
  await expect(
    page.getByText("Sua conta e seus registros pessoais foram excluídos."),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Entrar na conta" }),
  ).toBeVisible();
});

test("shows the bundled privacy policy offline, flagged as draft", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.getByText("Comunidade Esperança").first()).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("link", { name: "Sobre o Elo" }).click();
  await page.getByRole("link", { name: "política de privacidade" }).click();
  await expect(
    page.getByRole("heading", { name: "Política de privacidade do Elo" }),
  ).toBeVisible();
  await expect(page.getByText(/Rascunho em revisão/)).toBeVisible();
  await context.setOffline(false);
});

test("joins a church through an invite link", async ({ page, request }) => {
  const api = "http://127.0.0.1:4176/api";
  await request.post(api + "/demo/sessions", { data: { profile: "admin" } });
  const { code } = await (
    await request.post(api + "/churches/esperanca/invites", {
      data: { autoApprove: true },
    })
  ).json();
  await page.goto("/convite/" + code);
  await expect(
    page.getByRole("heading", { name: "Comunidade Esperança" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Entrar para participar" }).click();
  await page.getByLabel("Seu e-mail").fill("convidada@exemplo.org");
  await page.getByRole("button", { name: "Receber código" }).click();
  await page
    .getByLabel("Código de acesso")
    .fill(await latestCode("convidada@exemplo.org"));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByLabel("Nome de exibição").fill("Clara");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Participar desta igreja" }).click();
  await expect(
    page.getByText("Bem-vindo! Você agora participa desta igreja."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Oração" }).first().click();
  await expect(
    page.getByRole("button", { name: "Pedir oração" }),
  ).toBeVisible();
});
