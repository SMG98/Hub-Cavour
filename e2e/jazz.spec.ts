import { expect, test } from "@playwright/test";

/** Jazz de fundo: começa depois da abertura, segue tocando entre páginas e lembra as escolhas. */

const OWNER = { email: "dono@cavour.test", password: "senha-de-teste-e2e" };

async function entrar(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(OWNER.email);
  await page.getByLabel("Senha").fill(OWNER.password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("jazz entra depois da abertura e continua ao trocar de página", async ({ page }) => {
  await entrar(page);
  const player = page.getByTestId("jazz-player");
  await expect(player).toBeVisible();
  await expect(page.getByTestId("hub-intro")).toHaveCount(0, { timeout: 8000 });
  // Se o navegador pedir um clique antes de tocar, um clique em qualquer lugar basta.
  await expect(player).toContainText(/Tocando|Clique para tocar/, { timeout: 8000 });
  if (await player.getByText("Clique para tocar").isVisible()) await page.getByRole("heading", { name: "Visão geral" }).click();
  await expect(player).toContainText("Tocando");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("cavour_jazz")!).ligado)).toBe(true);

  const faixa = await player.locator(".font-display").textContent();
  await page.getByRole("link", { name: "Fornecedores", exact: true }).click();
  await expect(page).toHaveURL(/fornecedores/);
  await expect(player).toContainText("Tocando");
  await expect(player.locator(".font-display")).toHaveText(faixa!);

  await player.getByRole("button", { name: "Próxima faixa" }).click();
  await expect(player.locator(".font-display")).not.toHaveText(faixa!);
  await expect(player).toContainText("Tocando");

  await player.getByLabel("Volume do jazz").fill("60");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("cavour_jazz")!).volume)).toBeCloseTo(0.6);
});

test("pausar fica lembrado ao recarregar", async ({ page }) => {
  await entrar(page);
  const player = page.getByTestId("jazz-player");
  await expect(page.getByTestId("hub-intro")).toHaveCount(0, { timeout: 8000 });
  await expect(player).toContainText(/Tocando|Clique para tocar/, { timeout: 8000 });
  if (await player.getByText("Clique para tocar").isVisible()) await page.getByRole("heading", { name: "Visão geral" }).click();
  await player.getByRole("button", { name: "Pausar o jazz" }).click();
  await expect(player.getByRole("button", { name: "Tocar o jazz" })).toBeVisible();
  await expect(player).toContainText("Jazz de fundo");

  await page.reload();
  await page.waitForTimeout(1500);
  await expect(player).toContainText("Jazz de fundo");
  await page.getByRole("heading", { name: "Visão geral" }).click();
  await page.waitForTimeout(500);
  await expect(player).toContainText("Jazz de fundo");

  await player.getByRole("button", { name: "Tocar o jazz" }).click();
  await expect(player).toContainText("Tocando");
});

test("pasta de músicas: lista só para quem entrou e não deixa sair da pasta", async ({ page, request }) => {
  expect((await request.get("/api/musica", { maxRedirects: 0 })).status()).not.toBe(200);
  await entrar(page);
  await expect(page.getByTestId("jazz-player")).toBeVisible();
  const lista = await page.request.get("/api/musica");
  expect(lista.status()).toBe(200);
  expect(Array.isArray(await lista.json())).toBe(true);
  expect((await page.request.get("/api/musica/..%2F.env.local")).status()).toBe(400);
  expect((await page.request.get("/api/musica/nao-existe.mp3")).status()).toBe(404);
});
