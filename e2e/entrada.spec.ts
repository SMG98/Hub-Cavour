import { expect, test } from "@playwright/test";

/** Abertura animada do hub: toca uma vez logo após o login e some sozinha; não volta ao navegar nem recarregar. */

const OWNER = { email: "dono@cavour.test", password: "senha-de-teste-e2e" };

async function entrar(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(OWNER.email);
  await page.getByLabel("Senha").fill(OWNER.password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("abertura aparece só depois do login e libera o painel", async ({ page }) => {
  await entrar(page);
  const abertura = page.getByTestId("hub-intro");
  await expect(abertura).toBeVisible();
  await expect(abertura).toHaveCount(0, { timeout: 8000 });
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
  await expect(abertura).toHaveCount(0);
});

test("quem pede menos movimento vai direto ao painel", async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await entrar(page);
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
  await expect(page.getByTestId("hub-intro")).toBeHidden();
  await page.close();
});

test("botão de som silencia sem pular a abertura e a escolha fica lembrada", async ({ page }) => {
  await entrar(page);
  const abertura = page.getByTestId("hub-intro");
  await expect(abertura).toBeVisible();
  const botao = abertura.locator(".hub-intro-sound");
  // O clique em "Entrar" libera o áudio, então no Chromium o som toca e o botão oferece silenciar.
  await expect(botao).toHaveText("Silenciar");
  await botao.click();
  await expect(botao).toHaveText("Ativar som");
  await expect(abertura).not.toHaveClass(/hub-intro-leave/);
  expect(await page.evaluate(() => localStorage.getItem("cavour_intro_mudo"))).toBe("1");
});
