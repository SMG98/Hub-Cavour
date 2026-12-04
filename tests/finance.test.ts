import { beforeEach, describe, expect, it } from "vitest";
import { openDatabase, type DB } from "@/db/client";
import { seedReferenceData } from "@/db/seed";
import { lineTotalCents, parseMoneyToCents, parseQuantityToMilli } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { createCategory, listCategories, setCategoryArchived } from "@/modules/financeiro/categories";
import { createMovement, getMovement, listMovements, updateMovement } from "@/modules/financeiro/ledger";
import { computeBalances, computeSummary, setBaseline } from "@/modules/financeiro/summary";
import { createSupplier, listSuppliers, setSupplierArchived } from "@/modules/fornecedores/suppliers";
import { createPayable, getPayableDetail, listPayables, updatePayable } from "@/modules/contas-a-pagar/payables";
import { recordPayment, updatePayment, voidPayment } from "@/modules/contas-a-pagar/payments";
import { DomainError } from "@/lib/errors";

let db: DB;
const TODAY = "2026-12-04";
const catId = (name: string) => listCategories(db, { includeArchived: true }).find((c) => c.name === name)!.id;

beforeEach(() => {
  db = openDatabase(":memory:");
});

describe("dinheiro e datas", () => {
  it("converte valores digitados em centavos", () => {
    expect(parseMoneyToCents("1.234,56")).toBe(123456);
    expect(parseMoneyToCents("R$ 1.000,00")).toBe(100000);
    expect(parseMoneyToCents("1.000")).toBe(100000);
    expect(parseMoneyToCents("10,5")).toBe(1050);
    expect(parseMoneyToCents("10.50")).toBe(1050);
    expect(parseMoneyToCents("-5")).toBeNull();
    expect(parseMoneyToCents("abc")).toBeNull();
    expect(parseMoneyToCents("1,234")).toBeNull();
  });
  it("arredonda o total do item meio para cima no centavo", () => {
    expect(lineTotalCents(parseQuantityToMilli("3")!, 333)).toBe(999);
    expect(lineTotalCents(parseQuantityToMilli("1,5")!, 333)).toBe(500); // 499,5 → 500
    expect(lineTotalCents(parseQuantityToMilli("0,333")!, 100)).toBe(33); // 33,3 → 33
  });
  it("usa America/Sao_Paulo para hoje", () => {
    // 02:30 UTC de 05/12 ainda é 04/12 em São Paulo (UTC−3)
    expect(todayISO(new Date("2026-12-05T02:30:00Z"))).toBe("2026-12-04");
  });
});

describe("categorias", () => {
  it("semeia as sete categorias de forma idempotente, mesmo após renomear", () => {
    const names = listCategories(db).map((c) => c.name).sort();
    expect(names).toEqual(
      ["Caixa coletiva", "Caixas individuais", "Calcanheiras", "Carimbo", "Essência", "Formas", "Palmilha"].sort(),
    );
    db.$client.prepare("UPDATE categories SET name = 'Essências' WHERE seed_key = 'essencia'").run();
    seedReferenceData(db.$client);
    seedReferenceData(db.$client);
    expect(listCategories(db, { includeArchived: true })).toHaveLength(7);
  });
  it("mantém lançamentos históricos legíveis após arquivar a categoria", () => {
    const id = createCategory(db, "Couro").id;
    const m = createMovement(db, {
      kind: "despesa", date: "2026-11-10", amountCents: 5000, description: "Couro",
      expenseTypeId: "variavel", categoryId: id,
    });
    setCategoryArchived(db, id, true);
    const row = getMovement(db, m.id)!;
    expect(row.categoryName).toBe("Couro");
    expect(row.categoryArchived).toBe(1);
    // não aceita categoria arquivada em lançamento novo
    expect(() =>
      createMovement(db, { kind: "despesa", date: "2026-11-11", amountCents: 1, description: "x", expenseTypeId: "fixo", categoryId: id }),
    ).toThrow(DomainError);
    // mas permite corrigir o lançamento antigo mantendo a categoria
    updateMovement(db, m.id, { date: "2026-11-10", amountCents: 6000, description: "Couro", expenseTypeId: "variavel", categoryId: id });
    expect(getMovement(db, m.id)!.amountCents).toBe(6000);
  });
});

describe("saldos", () => {
  it("sem saldo inicial usa zero antes da primeira movimentação", () => {
    createMovement(db, { kind: "entrada", date: "2026-10-05", amountCents: 30000, description: "Venda" });
    createMovement(db, { kind: "entrada", date: "2026-11-05", amountCents: 50000, description: "Venda" });
    const b = computeBalances(db, "2026-11-01", "2026-11-30");
    expect(b.openingCents).toBe(30000);
    expect(b.closingCents).toBe(80000);
  });
  it("cenário 2: R$ 1.000 + 500 − 100 − 200 = R$ 1.200", () => {
    setBaseline(db, { date: "2026-11-01", amountCents: 100000 });
    createMovement(db, { kind: "entrada", date: "2026-11-03", amountCents: 50000, description: "Vendas loja" });
    createMovement(db, { kind: "despesa", date: "2026-11-04", amountCents: 10000, description: "Aluguel", expenseTypeId: "fixo", categoryId: catId("Carimbo") });
    createMovement(db, { kind: "pro_labore", date: "2026-11-05", amountCents: 20000, description: "Nathan", referenceMonth: "2026-11" });
    const s = computeSummary(db, "2026-11-01", "2026-11-30", TODAY);
    expect(s.openingCents).toBe(100000);
    expect(s.receiptsCents).toBe(50000);
    expect(s.outflowsCents).toBe(30000);
    expect(s.netCents).toBe(20000);
    expect(s.closingCents).toBe(120000);
    expect(s.outflowsByType.map((t) => [t.key, t.cents])).toEqual([["fixo", 10000], ["variavel", 0], ["pro_labore", 20000]]);
  });
  it("período que começa antes da data-base: abertura indisponível e fechamento a partir da base", () => {
    setBaseline(db, { date: "2026-11-15", amountCents: 100000 });
    createMovement(db, { kind: "entrada", date: "2026-11-10", amountCents: 7000, description: "antes" });
    createMovement(db, { kind: "entrada", date: "2026-11-20", amountCents: 5000, description: "depois" });
    const b = computeBalances(db, "2026-11-01", "2026-11-30");
    expect(b.openingCents).toBeNull();
    expect(b.closingCents).toBe(105000);
    expect(b.closingFromBaseline).toBe("2026-11-15");
    const s = computeSummary(db, "2026-11-01", "2026-11-30", TODAY);
    expect(s.receiptsCents).toBe(12000); // período inteiro
  });
  it("período que termina antes da data-base não tem saldos", () => {
    setBaseline(db, { date: "2026-12-01", amountCents: 100000 });
    const b = computeBalances(db, "2026-11-01", "2026-11-30");
    expect(b).toMatchObject({ openingCents: null, closingCents: null, beforeBaseline: true });
  });
  it("abertura soma movimentações da data-base até o dia anterior ao período", () => {
    setBaseline(db, { date: "2026-10-01", amountCents: 100000 });
    createMovement(db, { kind: "entrada", date: "2026-10-31", amountCents: 1000, description: "x" });
    createMovement(db, { kind: "entrada", date: "2026-11-01", amountCents: 2000, description: "y" });
    const b = computeBalances(db, "2026-11-01", "2026-11-30");
    expect(b.openingCents).toBe(101000);
    expect(b.closingCents).toBe(103000);
  });
  it("lançamento repetido com a mesma chave não duplica", () => {
    const a = createMovement(db, { kind: "entrada", date: "2026-11-03", amountCents: 100, description: "x", idempotencyKey: "k-123456789" });
    const b = createMovement(db, { kind: "entrada", date: "2026-11-03", amountCents: 100, description: "x", idempotencyKey: "k-123456789" });
    expect(b).toEqual({ id: a.id, duplicate: true });
    expect(listMovements(db, { start: "2026-11-01", end: "2026-11-30" })).toHaveLength(1);
  });
});

describe("contas a pagar e pagamentos (cenários 3 a 6)", () => {
  function setup() {
    setBaseline(db, { date: "2026-11-01", amountCents: 100000 });
    createMovement(db, { kind: "entrada", date: "2026-11-03", amountCents: 50000, description: "Vendas" });
    createMovement(db, { kind: "despesa", date: "2026-11-04", amountCents: 10000, description: "Aluguel", expenseTypeId: "fixo", categoryId: catId("Carimbo") });
    createMovement(db, { kind: "pro_labore", date: "2026-11-05", amountCents: 20000, description: "Nathan" });
    const supplierId = createSupplier(db, { name: "Caixas Brasil" });
    const { id } = createPayable(db, {
      supplierId, orderDate: "2026-11-06", paymentMethod: "pix",
      items: [{ description: "Caixas individuais", quantityMilli: 100000, unitPriceCents: 400 }],
      installments: [
        { dueDate: "2026-11-20", amountCents: 25000 },
        { dueDate: "2026-12-20", amountCents: 15000 },
      ],
    });
    const detail = () => getPayableDetail(db, id, TODAY)!;
    const close = () => computeSummary(db, "2026-11-01", "2026-11-30", TODAY).closingCents;
    return { supplierId, payableId: id, detail, close };
  }
  const pay = (installmentId: number, key: string, amountCents: number, paidDate = "2026-11-25") =>
    recordPayment(db, installmentId, key, {
      paidDate, amountCents, method: "pix", expenseTypeId: "variavel", categoryId: catId("Caixas individuais"),
    });

  it("valida que as parcelas somam o total", () => {
    const supplierId = createSupplier(db, { name: "F" });
    expect(() =>
      createPayable(db, {
        supplierId, orderDate: "2026-11-06", paymentMethod: "pix",
        items: [{ description: "x", quantityMilli: 1000, unitPriceCents: 40000 }],
        installments: [{ dueDate: "2026-11-20", amountCents: 30000 }],
      }),
    ).toThrow(/soma das parcelas/);
  });

  it("fluxo completo com pagamentos parciais, reenvio, vencimento e quitação", () => {
    const { supplierId, detail, close } = setup();
    // Cenário 3
    expect(detail().totalCents).toBe(40000);
    expect(detail().balanceCents).toBe(40000);
    expect(close()).toBe(120000);
    // Parcela 1 vence 20/11 e hoje é 04/12: vencida antes da quitação
    expect(detail().installments[0].overdue).toBe(true);
    expect(detail().overdue).toBe(true);
    expect(listPayables(db, { status: "vencido" }, TODAY)).toHaveLength(1);

    // Cenário 4
    const [i1, i2] = detail().installments;
    const first = pay(i1.id, "submit-0001", 10000);
    expect(detail().balanceCents).toBe(30000);
    expect(detail().status).toBe("parcial");
    expect(close()).toBe(110000);
    // reenvio do mesmo formulário
    const again = pay(i1.id, "submit-0001", 10000);
    expect(again).toEqual({ id: first.id, duplicate: true });
    expect(detail().balanceCents).toBe(30000);
    expect(close()).toBe(110000);

    // Pagamento a maior é rejeitado
    expect(() => pay(i1.id, "submit-0002", 15001)).toThrow(/maior que o saldo/);

    // Cenário 5
    pay(i1.id, "submit-0003", 15000);
    pay(i2.id, "submit-0004", 15000);
    const d = detail();
    expect(d.status).toBe("pago");
    expect(d.balanceCents).toBe(0);
    expect(d.overdue).toBe(false);
    expect(listSuppliers(db, {}, TODAY).find((s) => s.id === supplierId)!.outstandingCents).toBe(0);
    const s = computeSummary(db, "2026-11-01", "2026-11-30", TODAY);
    expect(s.outflowsByType.find((t) => t.key === "variavel")!.cents).toBe(40000);
    expect(s.expensesByCategory.find((c) => c.name === "Caixas individuais")!.cents).toBe(40000);
    expect(s.closingCents).toBe(80000);
    // cada pagamento gera exatamente uma despesa no caixa
    const linked = db.$client.prepare("SELECT COUNT(*) AS n FROM cash_movements WHERE supplier_payment_id IS NOT NULL").get() as { n: number };
    expect(linked.n).toBe(3);
  });

  it("corrigir e estornar um pagamento atualiza caixa e saldo juntos e guarda histórico", () => {
    const { detail, close } = setup();
    const i1 = detail().installments[0];
    const p = pay(i1.id, "submit-0101", 10000);
    updatePayment(db, p.id, { paidDate: "2026-11-26", amountCents: 12000, method: "boleto", expenseTypeId: "variavel", categoryId: catId("Caixas individuais") });
    expect(detail().balanceCents).toBe(28000);
    expect(close()).toBe(108000);
    const mv = db.$client.prepare("SELECT date, amount_cents AS a FROM cash_movements WHERE supplier_payment_id = ?").get(p.id) as { date: string; a: number };
    expect(mv).toEqual({ date: "2026-11-26", a: 12000 });
    // correção não pode passar do saldo
    expect(() =>
      updatePayment(db, p.id, { paidDate: "2026-11-26", amountCents: 25001, method: "pix", expenseTypeId: "variavel", categoryId: catId("Caixas individuais") }),
    ).toThrow(/maior que o saldo/);
    // despesa vinculada não pode ser editada pelo caixa
    const mvId = (db.$client.prepare("SELECT id FROM cash_movements WHERE supplier_payment_id = ?").get(p.id) as { id: number }).id;
    expect(() => updateMovement(db, mvId, { date: "2026-11-26", amountCents: 1, description: "x", expenseTypeId: "fixo", categoryId: catId("Formas") })).toThrow(/pagamento a fornecedor/);
    voidPayment(db, p.id);
    expect(detail().balanceCents).toBe(40000);
    expect(close()).toBe(120000);
    const revs = db.$client.prepare("SELECT action FROM supplier_payment_revisions WHERE supplier_payment_id = ? ORDER BY id").all(p.id);
    expect(revs).toEqual([{ action: "created" }, { action: "updated" }, { action: "voided" }]);
  });

  it("não permite remover parcela paga nem reduzir abaixo do pago", () => {
    const { payableId, supplierId, detail } = setup();
    const [i1, i2] = detail().installments;
    pay(i1.id, "submit-0201", 10000);
    const base = {
      supplierId, orderDate: "2026-11-06", paymentMethod: "pix",
      items: [{ description: "Caixas", quantityMilli: 1000, unitPriceCents: 40000 }],
    };
    expect(() => updatePayable(db, payableId, { ...base, installments: [{ id: i2.id, dueDate: "2026-12-20", amountCents: 40000 }] })).toThrow(DomainError);
    expect(() =>
      updatePayable(db, payableId, { ...base, installments: [{ id: i1.id, dueDate: "2026-11-20", amountCents: 5000 }, { id: i2.id, dueDate: "2026-12-20", amountCents: 35000 }] }),
    ).toThrow(DomainError);
    updatePayable(db, payableId, { ...base, installments: [{ id: i1.id, dueDate: "2026-11-20", amountCents: 20000 }, { id: i2.id, dueDate: "2026-12-20", amountCents: 20000 }] });
    expect(detail().balanceCents).toBe(30000);
  });

  it("mantém referências de fornecedor arquivado", () => {
    const { supplierId, payableId } = setup();
    setSupplierArchived(db, supplierId, true);
    expect(getPayableDetail(db, payableId, TODAY)!.supplierName).toBe("Caixas Brasil");
    expect(() =>
      createPayable(db, {
        supplierId, orderDate: "2026-11-06", paymentMethod: "pix",
        items: [{ description: "x", quantityMilli: 1000, unitPriceCents: 100 }],
        installments: [{ dueDate: "2026-11-20", amountCents: 100 }],
      }),
    ).toThrow(/arquivado/);
  });

  it("recusa pagamentos simultâneos que somados passariam do saldo", async () => {
    // Duas conexões ao mesmo arquivo simulam dois processos/abas.
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "cavour-")), "t.db");
    const a = openDatabase(file);
    const b = openDatabase(file);
    const supplierId = createSupplier(a, { name: "F" });
    const { id } = createPayable(a, {
      supplierId, orderDate: "2026-11-06", paymentMethod: "pix",
      items: [{ description: "x", quantityMilli: 1000, unitPriceCents: 10000 }],
      installments: [{ dueDate: "2026-11-20", amountCents: 10000 }],
    });
    const inst = getPayableDetail(a, id, TODAY)!.installments[0];
    const cat = listCategories(a)[0].id;
    const input = { paidDate: "2026-11-25", amountCents: 8000, method: "pix", expenseTypeId: "fixo", categoryId: cat };
    recordPayment(a, inst.id, "conn-a-0001", input);
    expect(() => recordPayment(b, inst.id, "conn-b-0001", input)).toThrow(/maior que o saldo/);
    expect(getPayableDetail(b, id, TODAY)!.balanceCents).toBe(2000);
  });
});
