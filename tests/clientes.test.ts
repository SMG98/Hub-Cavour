import { beforeEach, describe, expect, it } from "vitest";
import { openDatabase, type DB } from "@/db/client";
import { DomainError } from "@/lib/errors";
import {
  ageOn,
  birthdaysInMonth,
  createCustomer,
  customerOverview,
  listCustomers,
  productCountsForCustomer,
  setCustomerArchived,
  updateCustomer,
} from "@/modules/clientes/customers";
import { createOrder, deleteOrder, getOrder, listOrders, setOrderStatus, updateOrder } from "@/modules/clientes/orders";

let db: DB;
const TODAY = "2026-12-04";

beforeEach(() => {
  db = openDatabase(":memory:");
});

function fieldErrors(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainError) return e.fieldErrors;
    throw e;
  }
  throw new Error("esperava erro");
}

describe("cadastro de clientes", () => {
  it("exige só o nome e valida os opcionais", () => {
    const id = createCustomer(db, { name: "  Gabriel  Souza " }, TODAY);
    expect(listCustomers(db, {})[0]).toMatchObject({ id, name: "Gabriel Souza", birthDate: null, company: null });
    expect(fieldErrors(() => createCustomer(db, { name: "" }, TODAY))).toHaveProperty("name");
    expect(fieldErrors(() => createCustomer(db, { name: "X", birthDate: "2030-01-01" }, TODAY))).toHaveProperty("birthDate");
    expect(fieldErrors(() => createCustomer(db, { name: "X", email: "abc" }, TODAY))).toHaveProperty("email");
  });

  it("guarda nascimento, endereço, empresa e normaliza o Instagram", () => {
    const id = createCustomer(
      db,
      { name: "Ana", birthDate: "1990-12-20", address: "Rua A, 10\nSão Paulo", company: "Banco X", instagram: "https://instagram.com/ana.c/" },
      TODAY,
    );
    const c = listCustomers(db, {}).find((r) => r.id === id)!;
    expect(c).toMatchObject({ birthDate: "1990-12-20", address: "Rua A, 10\nSão Paulo", company: "Banco X", instagram: "ana.c" });
    updateCustomer(db, id, { name: "Ana Lima", instagram: "@ana.lima" }, TODAY);
    expect(listCustomers(db, { q: "lima" })[0]).toMatchObject({ name: "Ana Lima", instagram: "ana.lima", company: null });
  });

  it("calcula idade e aniversariantes do mês", () => {
    expect(ageOn("1990-12-20", TODAY)).toBe(35);
    expect(ageOn("1990-12-04", TODAY)).toBe(36);
    createCustomer(db, { name: "B", birthDate: "1985-12-25" }, TODAY);
    createCustomer(db, { name: "A", birthDate: "1990-12-02" }, TODAY);
    createCustomer(db, { name: "C", birthDate: "1990-11-02" }, TODAY);
    expect(birthdaysInMonth(db, "12").map((b) => b.name)).toEqual(["A", "B"]);
  });

  it("arquivar esconde da lista e impede novos pedidos", () => {
    const id = createCustomer(db, { name: "Z" }, TODAY);
    setCustomerArchived(db, id, true);
    expect(listCustomers(db, {})).toHaveLength(0);
    expect(listCustomers(db, { includeArchived: true })).toHaveLength(1);
    expect(
      fieldErrors(() => createOrder(db, { customerId: id, orderDate: TODAY, status: "entregue", items: [{ productType: "cinto", quantity: 1, unitPriceCents: 100 }] })),
    ).toHaveProperty("customerId");
  });
});

describe("pedidos com vários produtos", () => {
  it("lança sapato, cinto e mochila num pedido só e conta por tipo e situação", () => {
    const gabriel = createCustomer(db, { name: "Gabriel" }, TODAY);
    const id = createOrder(db, {
      customerId: gabriel,
      orderDate: TODAY,
      status: "entregue",
      channel: "whatsapp",
      items: [
        { productType: "sapato", description: "Oxford 41", quantity: 2, unitPriceCents: 45000 },
        { productType: "cinto", quantity: 1, unitPriceCents: 12000 },
        { productType: "mochila", quantity: 1, unitPriceCents: 38000 },
      ],
    });
    const o = getOrder(db, id)!;
    expect(o.items).toHaveLength(3);
    expect(o.totalCents).toBe(2 * 45000 + 12000 + 38000);

    createOrder(db, { customerId: gabriel, orderDate: TODAY, status: "em_andamento", items: [{ productType: "carteira", quantity: 1, unitPriceCents: 9000 }] });
    createOrder(db, { customerId: gabriel, orderDate: TODAY, status: "desejado", items: [{ productType: "mala_de_terno", quantity: 1, unitPriceCents: null }] });

    const counts = productCountsForCustomer(db, gabriel);
    expect(counts.entregue).toEqual({ sapato: 2, cinto: 1, carteira: 0, mochila: 1, mala_de_terno: 0 });
    expect(counts.em_andamento.carteira).toBe(1);
    expect(counts.desejado.mala_de_terno).toBe(1);

    const row = listCustomers(db, {})[0];
    expect(row).toMatchObject({ purchasedItems: 4, inProgressItems: 1, wishedItems: 1, spentCents: 140000 + 9000, lastPurchaseDate: TODAY });
    expect(customerOverview(db)).toEqual({ customers: 1, inProgress: 1, wished: 1 });
  });

  it("exige preço em compras, mas não em desejos", () => {
    const c = createCustomer(db, { name: "G" }, TODAY);
    const noPrice = [{ productType: "sapato", quantity: 1, unitPriceCents: null }];
    expect(fieldErrors(() => createOrder(db, { customerId: c, orderDate: TODAY, status: "entregue", items: noPrice }))).toHaveProperty("items.0.unitPrice");
    const wish = createOrder(db, { customerId: c, orderDate: TODAY, status: "desejado", items: noPrice });
    expect(getOrder(db, wish)!.totalCents).toBe(0);
    // Desejo sem preço não vira compra até ter preço.
    expect(() => setOrderStatus(db, wish, "em_andamento")).toThrow(DomainError);
    updateOrder(db, wish, { customerId: c, orderDate: TODAY, status: "desejado", items: [{ productType: "sapato", quantity: 1, unitPriceCents: 50000 }] });
    setOrderStatus(db, wish, "em_andamento");
    expect(getOrder(db, wish)).toMatchObject({ status: "em_andamento", totalCents: 50000 });
  });

  it("valida produto, quantidade e situação", () => {
    const c = createCustomer(db, { name: "G" }, TODAY);
    const errs = fieldErrors(() =>
      createOrder(db, { customerId: c, orderDate: "", status: "x", items: [{ productType: "bolsa", quantity: 0, unitPriceCents: 100 }] }),
    );
    expect(Object.keys(errs).sort()).toEqual(["items.0.productType", "items.0.quantity", "orderDate", "status"]);
    expect(fieldErrors(() => createOrder(db, { customerId: c, orderDate: TODAY, status: "entregue", items: [] }))).toHaveProperty("items");
  });

  it("editar troca os itens e excluir remove o pedido", () => {
    const c = createCustomer(db, { name: "G" }, TODAY);
    const id = createOrder(db, { customerId: c, orderDate: TODAY, status: "entregue", items: [{ productType: "cinto", quantity: 1, unitPriceCents: 100 }] });
    updateOrder(db, id, {
      customerId: c,
      orderDate: TODAY,
      status: "entregue",
      items: [
        { productType: "sapato", quantity: 1, unitPriceCents: 200 },
        { productType: "carteira", quantity: 3, unitPriceCents: 50 },
      ],
    });
    expect(getOrder(db, id)!.items.map((i) => i.productType)).toEqual(["sapato", "carteira"]);
    expect(getOrder(db, id)!.totalCents).toBe(350);
    deleteOrder(db, id);
    expect(listOrders(db, { customerId: c })).toHaveLength(0);
    expect(db.$client.prepare("SELECT COUNT(*) AS n FROM customer_order_items").get()).toEqual({ n: 0 });
  });
});
