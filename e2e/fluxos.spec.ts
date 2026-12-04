import { expect, test, type Page } from "@playwright/test";

/**
 * Fluxos de verificação da primeira versão (seção 6 da especificação), pela interface.
 * As datas são relativas a "hoje" em São Paulo para o teste valer em qualquer dia.
 */

const OWNER = { email: "dono@cavour.test", password: "senha-de-teste-e2e" };

function isoInSaoPaulo(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
const TODAY = isoInSaoPaulo();
const MONTH_START = `${TODAY.slice(0, 7)}-01`;
const brl = (s: string) => new RegExp(`R\\$\\s${s.replace(/\./g, "\\.")}`);

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(OWNER.email);
  await page.getByLabel("Senha").fill(OWNER.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
}

function stat(page: Page, label: string) {
  return page.locator(".card", { has: page.getByText(label, { exact: true }) }).first();
}

async function closingBalance(page: Page) {
  await page.goto("/financeiro");
  return stat(page, "Saldo final");
}

test.describe.serial("Cavour Hub — fluxos da especificação", () => {
  let page: Page;
  let payableUrl = "";

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    await login(page);
  });

  test("1 e 2: cadastros básicos, lançamentos e saldo final de R$ 1.200,00", async () => {
    // Fornecedor
    await page.goto("/fornecedores");
    await expect(page.getByText("Nenhum fornecedor cadastrado ainda.")).toBeVisible();
    await page.getByRole("link", { name: "+ Novo fornecedor" }).click();
    await page.getByLabel("Nome do fornecedor").fill("Caixas Brasil");
    await page.getByLabel("Pessoa de contato").fill("Marta");
    await page.getByLabel("WhatsApp ou telefone").fill("(11) 98888-7777");
    await page.getByRole("button", { name: "Cadastrar fornecedor" }).click();
    await expect(page.getByRole("heading", { name: "Caixas Brasil" })).toBeVisible();

    // Categoria
    await page.goto("/financeiro/categorias");
    for (const name of ["Essência", "Formas", "Calcanheiras", "Caixas individuais", "Caixa coletiva", "Carimbo", "Palmilha"]) {
      await expect(page.locator(`input[value="${name}"]`)).toHaveCount(1);
    }
    const novaCategoria = page.locator("form", { has: page.getByRole("button", { name: "Adicionar" }) });
    await novaCategoria.getByLabel("Nome").fill("Aluguel");
    await novaCategoria.getByRole("button", { name: "Adicionar" }).click();
    await expect(page.getByText("Categoria “Aluguel” criada.")).toBeVisible();

    // Saldo inicial
    await page.goto("/financeiro/saldo-inicial");
    await page.getByLabel("Data de início").fill(MONTH_START);
    await page.getByLabel("Saldo em caixa nesta data").fill("1.000,00");
    await page.getByRole("button", { name: "Salvar saldo inicial" }).click();
    await expect(page.getByRole("heading", { name: "Resumo financeiro" })).toBeVisible();

    // Entrada
    await page.getByRole("link", { name: "+ Nova entrada" }).click();
    await page.getByLabel("Data do recebimento").fill(TODAY);
    await page.getByLabel("Valor").fill("500,00");
    await page.getByLabel("Descrição").fill("Vendas do site");
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByRole("cell", { name: "Vendas do site" })).toBeVisible();

    // Despesa fixa (validação: sem categoria → erro em português)
    await page.goto("/financeiro/fluxo-de-caixa/novo?tipo=despesa");
    await page.getByLabel("Data do pagamento").fill(TODAY);
    await page.getByLabel("Valor").fill("100,00");
    await page.getByLabel("Descrição").fill("Aluguel do ateliê");
    await page.getByLabel("Tipo de despesa").selectOption({ label: "Custo fixo" });
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.locator(".alert-error")).toContainText("Escolha a categoria.");
    await expect(page.getByLabel("Descrição")).toHaveValue("Aluguel do ateliê");
    await page.getByLabel("Categoria").selectOption({ label: "Aluguel" });
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByRole("cell", { name: "Aluguel do ateliê" })).toBeVisible();

    // Pró-labore
    await page.goto("/financeiro/pro-labore");
    await expect(page.getByText("Nenhum pró-labore neste período.")).toBeVisible();
    await page.getByRole("link", { name: "Registrar pró-labore" }).first().click();
    await page.getByLabel("Data do pagamento").fill(TODAY);
    await page.getByLabel("Valor").fill("200,00");
    await page.getByLabel("Descrição ou quem recebeu").fill("Nathan");
    await page.getByLabel("Mês de referência (opcional)").fill(TODAY.slice(0, 7));
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByRole("cell", { name: "Nathan" })).toBeVisible();

    // Recarregar e conferir persistência
    await page.reload();
    await expect(page.getByRole("cell", { name: "Nathan" })).toBeVisible();
    await expect(stat(page, "Total no período")).toContainText(brl("200,00"));
    await page.goto("/financeiro/fluxo-de-caixa");
    for (const d of ["Vendas do site", "Aluguel do ateliê", "Nathan"]) await expect(page.getByRole("cell", { name: d })).toBeVisible();
    await page.goto("/fornecedores");
    await expect(page.getByRole("link", { name: "Caixas Brasil" })).toBeVisible();

    // Cenário 2
    await page.goto("/financeiro");
    await expect(stat(page, "Saldo inicial")).toContainText(brl("1.000,00"));
    await expect(stat(page, "Entradas recebidas")).toContainText(brl("500,00"));
    await expect(stat(page, "Saídas pagas")).toContainText(brl("300,00"));
    await expect(stat(page, "Saldo final")).toContainText(brl("1.200,00"));
  });

  test("3: pedido de R$ 400,00 em duas parcelas não altera o caixa", async () => {
    await page.goto("/fornecedores");
    await page.getByRole("link", { name: "Caixas Brasil" }).click();
    await page.getByRole("link", { name: "+ Nova conta a pagar" }).click();
    await expect(page.getByLabel("Fornecedor")).toHaveValue(/\d+/);
    await page.getByLabel("Forma de pagamento combinada").selectOption("pix");
    await page.getByLabel("Descrição", { exact: true }).fill("Caixas individuais para sapatos");
    await page.getByLabel("Qtd.").fill("1");
    await page.getByLabel("Preço unitário (R$)").fill("400,00");
    await expect(page.getByTestId("payable-total")).toHaveText(brl("400,00"));
    await page.getByLabel("Vencimento da parcela 1").fill(isoInSaoPaulo(-2));
    await page.getByLabel("Valor da parcela 1").fill("250,00");
    await page.getByRole("button", { name: "+ Adicionar parcela" }).click();
    await expect(page.getByLabel("Valor da parcela 2")).toHaveValue("150,00");
    await page.getByLabel("Vencimento da parcela 2").fill(isoInSaoPaulo(30));
    await page.getByRole("button", { name: "Salvar conta a pagar" }).click();
    await expect(page.getByText("Conta a pagar salva.")).toBeVisible();
    payableUrl = page.url().split("?")[0];

    await expect(stat(page, "Saldo a pagar")).toContainText(brl("400,00"));
    // Cenário 5 (parte): parcela vencida com saldo é sinalizada antes da quitação
    await expect(page.getByTestId("installment-1")).toContainText("Vencido");
    await expect(page.getByTestId("installment-2")).not.toContainText("Vencido");
    await expect(await closingBalance(page)).toContainText(brl("1.200,00"));
    await expect(stat(page, "Vencido")).toContainText(brl("250,00"));
  });

  test("4: pagamento parcial de R$ 100,00 e reenvio da mesma submissão", async () => {
    await page.goto(payableUrl);
    await page.getByTestId("installment-1").getByRole("link", { name: "Registrar pagamento" }).click();
    await page.getByLabel("Valor pago").fill("100,00");
    await expect(page.getByLabel("Forma de pagamento usada")).toHaveValue("pix");
    await page.getByLabel("Tipo de despesa").selectOption({ label: "Custo variável" });
    await page.getByLabel("Categoria").selectOption({ label: "Caixas individuais" });

    // Simula um reenvio de rede: a mesma requisição chega duas vezes ao servidor.
    let posts = 0;
    await page.route("**/pagar?**", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      posts++;
      await route.fetch();
      const second = await route.fetch();
      await route.fulfill({ response: second });
    });
    await page.getByRole("button", { name: "Registrar pagamento" }).click();
    await expect(page.getByText("Pagamento registrado e lançado no fluxo de caixa.")).toBeVisible();
    await page.unroute("**/pagar?**");
    expect(posts).toBe(1);

    await expect(stat(page, "Saldo a pagar")).toContainText(brl("300,00"));
    await expect(page.getByText("Parcialmente pago").first()).toBeVisible();
    const pagamentos = page.locator("section", { has: page.getByRole("heading", { name: "Pagamentos" }) });
    await expect(pagamentos.locator("tbody tr")).toHaveCount(1);
    await expect(await closingBalance(page)).toContainText(brl("1.100,00"));
  });

  test("6 (parte): pagamento acima do saldo é recusado", async () => {
    await page.goto(payableUrl);
    await page.getByTestId("installment-1").getByRole("link", { name: "Registrar pagamento" }).click();
    await page.getByLabel("Valor pago").fill("200,00");
    await page.getByLabel("Tipo de despesa").selectOption({ label: "Custo variável" });
    await page.getByLabel("Categoria").selectOption({ label: "Caixas individuais" });
    await page.getByRole("button", { name: "Registrar pagamento" }).click();
    await expect(page.locator(".alert-error")).toContainText("maior que o saldo em aberto da parcela");
    await page.goto(payableUrl);
    await expect(stat(page, "Saldo a pagar")).toContainText(brl("300,00"));
  });

  test("5: quitação das duas parcelas", async () => {
    for (const n of [1, 2]) {
      await page.goto(payableUrl);
      await page.getByTestId(`installment-${n}`).getByRole("link", { name: "Registrar pagamento" }).click();
      await expect(page.getByLabel("Valor pago")).toHaveValue("150,00");
      await page.getByLabel("Tipo de despesa").selectOption({ label: "Custo variável" });
      await page.getByLabel("Categoria").selectOption({ label: "Caixas individuais" });
      await page.getByRole("button", { name: "Registrar pagamento" }).click();
      await expect(page.getByText("Pagamento registrado e lançado no fluxo de caixa.")).toBeVisible();
    }
    await expect(stat(page, "Saldo a pagar")).toContainText(brl("0,00"));
    await expect(page.locator("main").getByText("Pago", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Vencido")).toHaveCount(0);

    await page.goto("/fornecedores");
    const row = page.getByRole("row", { name: /Caixas Brasil/ });
    await expect(row.locator("td").nth(2)).toHaveText(brl("0,00"));

    await page.goto("/financeiro");
    const tipos = page.locator("section", { has: page.getByRole("heading", { name: "Saídas pagas por tipo" }) });
    await expect(tipos.getByRole("row", { name: /Custo variável/ })).toContainText(brl("400,00"));
    await expect(stat(page, "Saldo final")).toContainText(brl("800,00"));
  });

  test("6: categoria arquivada continua legível no histórico", async () => {
    await page.goto("/financeiro/categorias");
    const row = page.getByTestId("categoria-Aluguel");
    await row.getByRole("button", { name: "Arquivar" }).click();
    await expect(row.getByText("arquivada")).toBeVisible();

    await page.goto("/financeiro/fluxo-de-caixa");
    const despesa = page.getByRole("row", { name: /Aluguel do ateliê/ });
    await expect(despesa).toContainText("Aluguel");
    await expect(despesa).toContainText("arquivada");

    await page.goto("/financeiro/fluxo-de-caixa/novo?tipo=despesa");
    await expect(page.getByLabel("Categoria").locator("option", { hasText: "Aluguel" })).toHaveCount(0);
  });

  test("6: quem não tem acesso não lê nem altera registros financeiros", async ({ browser }) => {
    // Sem sessão
    const anon = await browser.newContext();
    const p1 = await anon.newPage();
    for (const path of ["/financeiro", "/financeiro/fluxo-de-caixa", "/fornecedores", payableUrl.replace(/^https?:\/\/[^/]+/, "")]) {
      const res = await p1.goto(path);
      expect(new URL(p1.url()).pathname).toBe("/login");
      expect(await res!.text()).not.toContain("Caixas Brasil");
    }
    // Cookie forjado
    const forged = await browser.newContext();
    await forged.addCookies([{ name: "cavour_session", value: "forjado", url: page.url() }]);
    const p2 = await forged.newPage();
    await p2.goto("/financeiro/fluxo-de-caixa");
    expect(new URL(p2.url()).pathname).toBe("/login");
    await expect(p2.getByText("Vendas do site")).toHaveCount(0);

    // Formulário aberto com sessão, enviado depois que a sessão deixa de existir
    const ctx = await browser.newContext();
    const p3 = await ctx.newPage();
    await login(p3);
    await p3.goto("/financeiro/fluxo-de-caixa/novo?tipo=entrada");
    await p3.getByLabel("Valor").fill("999,00");
    await p3.getByLabel("Descrição").fill("Tentativa sem acesso");
    await ctx.clearCookies();
    await p3.getByRole("button", { name: "Salvar" }).click();
    await p3.waitForURL("**/login");
    await page.goto("/financeiro/fluxo-de-caixa?q=Tentativa");
    await expect(page.getByText("Nenhum lançamento com esses filtros.")).toBeVisible();

    await anon.close();
    await forged.close();
    await ctx.close();
  });
});
