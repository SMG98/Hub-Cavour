import { expect, test, type Page } from "@playwright/test";

/** Aba Clientes: cadastro, pedido com vários produtos, desejo sem estoque e contagem por tipo. */

const OWNER = { email: "dono@cavour.test", password: "senha-de-teste-e2e" };

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(OWNER.email);
  await page.getByLabel("Senha").fill(OWNER.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
}

async function fillLine(page: Page, i: number, type: string, desc: string, qty: string, price: string) {
  await page.getByLabel("Produto", { exact: true }).nth(i).selectOption({ label: type });
  await page.getByLabel("Modelo, cor, tamanho").nth(i).fill(desc);
  await page.getByLabel("Qtd.").nth(i).fill(qty);
  await page.getByLabel("Preço unitário (R$)").nth(i).fill(price);
}

test("cadastra cliente, lança pedido com 3 produtos e um desejo", async ({ page }) => {
  await login(page);
  await page.getByRole("navigation", { name: "Áreas" }).getByRole("link", { name: "Clientes" }).click();
  await expect(page.getByText("Nenhum cliente cadastrado ainda.")).toBeVisible();

  await page.getByRole("link", { name: "+ Novo cliente" }).click();
  await page.getByRole("button", { name: "Cadastrar cliente" }).click();
  await expect(page.locator(".alert-error")).toHaveText("Informe o nome do cliente.");
  await page.getByLabel("Nome do cliente").fill("Gabriel Teste");
  await page.getByLabel("Data de nascimento").fill("1992-03-15");
  await page.getByLabel("Empresa onde trabalha").fill("Escritório Alfa");
  await page.getByLabel("WhatsApp ou telefone").fill("(11) 97777-6666");
  await page.getByLabel("Endereço").fill("Rua das Flores, 100\nSão Paulo - SP");
  await page.getByLabel("Em seguida, lançar um pedido").check();
  await page.getByRole("button", { name: "Cadastrar cliente" }).click();

  // Pedido já vem com o cliente escolhido
  await expect(page.getByRole("heading", { name: "Novo pedido" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Cliente" })).toHaveValue(/\d+/);
  await page.getByLabel("Canal de venda").selectOption({ label: "WhatsApp" });
  await fillLine(page, 0, "Sapato", "Oxford marrom 41", "1", "450,00");
  await page.getByRole("button", { name: "+ Adicionar produto" }).click();
  await fillLine(page, 1, "Cinto", "Couro preto", "1", "120,00");
  await page.getByRole("button", { name: "+ Adicionar produto" }).click();
  await fillLine(page, 2, "Mochila", "", "1", "380,00");
  await expect(page.getByTestId("order-total")).toHaveText(/R\$\s950,00/);
  await page.getByRole("button", { name: "Salvar pedido" }).click();
  await expect(page.getByText("Pedido salvo.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Oxford marrom 41" })).toBeVisible();

  // Desejo sem estoque, sem preço
  await page.getByRole("link", { name: "Gabriel Teste" }).first().click();
  await expect(page.getByText("(34 anos)").or(page.getByText("(33 anos)"))).toBeVisible();
  await page.getByRole("link", { name: "+ Novo pedido" }).click();
  await page.getByLabel("Desejado (sem estoque)").check();
  await page.getByLabel("Produto", { exact: true }).selectOption({ label: "Mala de terno" });
  await page.getByLabel("Modelo, cor, tamanho").fill("Mala grafite");
  await page.getByRole("button", { name: "Salvar pedido" }).click();
  await expect(page.getByText("Pedido salvo.")).toBeVisible();

  // Contagem por tipo no cadastro
  await page.getByRole("link", { name: "Gabriel Teste" }).first().click();
  const table = page.getByRole("table", { name: "Produtos por tipo" });
  await expect(table.getByRole("row", { name: /Sapatos\s+1/ })).toBeVisible();
  await expect(table.getByRole("row", { name: /Malas de terno\s+—\s+—\s+1/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Gostaria de comprar" })).toBeVisible();

  // Lista de desejos
  await page.getByRole("link", { name: "Lista de desejos" }).click();
  await expect(page.getByRole("cell", { name: "Mala grafite" })).toBeVisible();

  // Lista de clientes
  await page.getByRole("navigation", { name: "Clientes" }).getByRole("link", { name: "Clientes" }).click();
  const row = page.getByRole("row", { name: /Gabriel Teste/ });
  await expect(row).toContainText("R$ 950,00");
});
