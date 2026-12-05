import { expect, test, type Page } from "@playwright/test";

/** Aba Produtos: cadastro com grade, foto, estoque e pedido de cliente ligado ao catálogo. */

const OWNER = { email: "dono@cavour.test", password: "senha-de-teste-e2e" };

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(OWNER.email);
  await page.getByLabel("Senha").fill(OWNER.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
}

test("cadastra produto com grade, foto e estoque, e vende pelo pedido do cliente", async ({ page }) => {
  await login(page);
  await page.getByRole("navigation", { name: "Áreas" }).getByRole("link", { name: "Produtos" }).click();
  await expect(page.getByText("Nenhum produto cadastrado ainda.")).toBeVisible();

  await page.getByRole("link", { name: "+ Novo produto" }).click();
  await page.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(page.locator(".alert-error")).toHaveText("Informe o nome do produto.");

  await page.getByLabel("Nome do produto").fill("Oxford Milano");
  await page.getByLabel("Linha ou coleção").fill("Clássicos");
  await page.getByLabel("Material").fill("Couro de bezerro");
  await page.getByLabel("Custo por peça").fill("180,00");
  await page.getByLabel("Preço de venda").fill("590,00");
  await expect(page.getByTestId("margin-box")).toContainText("69,5%");

  await page.getByLabel("Cor", { exact: true }).fill("Preto");
  await page.getByLabel("Tamanhos / numeração").fill("40, 41");
  await page.getByRole("button", { name: "Gerar variações" }).click();
  await page.getByLabel("Cor", { exact: true }).fill("Marrom");
  await page.getByLabel("Tamanhos / numeração").fill("41");
  await page.getByRole("button", { name: "Gerar variações" }).click();
  await expect(page.getByLabel(/^Cor da variação/)).toHaveCount(3);
  await page.getByLabel("Estoque da variação 1").fill("3");
  await page.getByLabel("Estoque da variação 2").fill("1");
  await expect(page.getByTestId("stock-total")).toHaveText("4");
  await page.getByRole("button", { name: "Cadastrar produto" }).click();

  await expect(page.getByText("Produto cadastrado. Agora adicione as fotos.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Oxford Milano" })).toBeVisible();
  await expect(page.getByText("SAP-0001", { exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "SAP-0001-PRE-40" })).toBeVisible();

  // Foto: uma captura de tela serve de imagem de teste.
  const png = await page.screenshot();
  await page.getByTestId("photo-input").setInputFiles({ name: "oxford.png", mimeType: "image/png", buffer: png });
  await expect(page.getByAltText("Oxford Milano")).toBeVisible();
  await expect(page.getByText("Capa")).toBeVisible();

  // Entrada de mercadoria
  await page.getByLabel("Variação").selectOption({ label: "Marrom · 41 (estoque 0)" });
  await page.getByLabel("Quantidade").fill("2");
  await page.getByLabel("Observação").fill("Lote dezembro");
  await page.getByRole("button", { name: "Registrar" }).click();
  await expect(page.getByText("Movimentação registrada.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Lote dezembro" })).toBeVisible();

  // Catálogo mostra o card com a foto
  await page.getByRole("link", { name: "Produtos", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Oxford Milano" })).toBeVisible();
  await expect(page.getByText("6 em estoque")).toBeVisible();

  // Pedido de cliente escolhendo do catálogo
  await page.goto("/clientes/novo");
  await page.getByLabel("Nome do cliente").fill("Cliente Catálogo");
  await page.getByLabel("Em seguida, lançar um pedido").check();
  await page.getByRole("button", { name: "Cadastrar cliente" }).click();
  await expect(page.getByRole("heading", { name: "Novo pedido" })).toBeVisible();
  await page.getByLabel("Do catálogo").selectOption({ label: "Oxford Milano · Preto · 40 (3 em estoque)" });
  await expect(page.getByLabel("Produto", { exact: true })).toHaveValue("sapato");
  await expect(page.getByLabel("Modelo, cor, tamanho")).toHaveValue("Oxford Milano Preto 40");
  await expect(page.getByLabel("Preço unitário (R$)")).toHaveValue("590,00");
  await page.getByLabel("Qtd.").fill("2");
  await page.getByRole("button", { name: "Salvar pedido" }).click();
  await expect(page.getByText("Pedido salvo.")).toBeVisible();

  await page.getByRole("link", { name: "Oxford Milano Preto 40" }).click();
  await expect(page.getByRole("heading", { name: "Oxford Milano" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cliente Catálogo", exact: true })).toBeVisible();
  await expect(page.getByRole("row", { name: /Preto · 40/ }).first()).toContainText("1 · baixo");

  // Estoque geral
  await page.goto("/produtos/estoque?nivel=baixo");
  await expect(page.getByRole("table", { name: "Estoque por variação" }).getByRole("row")).toHaveCount(4); // cabeçalho + 2 + total
});
