import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { openDatabase, type DB } from "@/db/client";
import { DomainError } from "@/lib/errors";
import { createCustomer } from "@/modules/clientes/customers";
import { createOrder, deleteOrder, getOrder, setOrderStatus, updateOrder } from "@/modules/clientes/orders";
import { addPhoto, deletePhoto, setCoverPhoto } from "@/modules/produtos/photos";
import {
  catalogOptions,
  catalogOverview,
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  marginInfo,
  nextSku,
  productOrders,
  setProductArchived,
  updateProduct,
  variantLabel,
} from "@/modules/produtos/products";
import { addStockMovement, deleteStockMovement, listMovements, listStock } from "@/modules/produtos/stock";

let db: DB;
const TODAY = "2026-12-05";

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

function oxford() {
  return createProduct(
    db,
    {
      category: "sapato",
      name: "Oxford Milano",
      collection: "Clássicos",
      material: "Couro de bezerro",
      costCents: 18000,
      priceCents: 59000,
      lowStockThreshold: 1,
      variants: [
        { color: "Preto", size: "40", initialStock: 3 },
        { color: "Preto", size: "41", initialStock: 1 },
        { color: "Marrom", size: "41", initialStock: 0 },
      ],
    },
    TODAY,
  );
}

const stockOf = (productId: number) => Object.fromEntries(getProduct(db, productId)!.variants.map((v) => [variantLabel(v), v.stock]));

describe("cadastro de produtos", () => {
  it("gera código automático por categoria e para cada variação", () => {
    const id = oxford();
    const p = getProduct(db, id)!;
    expect(p.sku).toBe("SAP-0001");
    expect(p.variants.map((v) => v.sku)).toEqual(["SAP-0001-PRE-40", "SAP-0001-PRE-41", "SAP-0001-MAR-41"]);
    expect(stockOf(id)).toEqual({ "Preto · 40": 3, "Preto · 41": 1, "Marrom · 41": 0 });
    expect(nextSku(db, "sapato")).toBe("SAP-0002");
    expect(nextSku(db, "cinto")).toBe("CIN-0001");
  });

  it("sem variações cria uma variação única", () => {
    const id = createProduct(db, { category: "carteira", name: "Carteira Slim", priceCents: 19000, variants: [] }, TODAY);
    const p = getProduct(db, id)!;
    expect(p.variants).toHaveLength(1);
    expect(variantLabel(p.variants[0])).toBe("Único");
  });

  it("valida nome, categoria, código repetido, variação repetida e valores", () => {
    oxford();
    const errs = fieldErrors(() =>
      createProduct(
        db,
        {
          category: "bolsa",
          name: "",
          sku: "sap-0001",
          costCents: NaN,
          variants: [{ color: "Preto", size: "40" }, { color: "preto", size: "40" }, { initialStock: -1 }],
        },
        TODAY,
      ),
    );
    expect(Object.keys(errs).sort()).toEqual(["category", "cost", "name", "sku", "variants.1", "variants.2.stock"]);
  });

  it("editar mantém as variações, cria novas e arquiva as que já tiveram movimento", () => {
    const id = oxford();
    const [p40, p41, m41] = getProduct(db, id)!.variants;
    addStockMovement(db, { variantId: p41.id, kind: "entrada", quantity: 2, date: TODAY });
    updateProduct(
      db,
      id,
      {
        category: "sapato",
        name: "Oxford Milano II",
        sku: "SAP-0001",
        priceCents: 62000,
        costCents: 18000,
        variants: [
          { id: p40.id, color: "Preto", size: "40", sku: p40.sku },
          { color: "Preto", size: "42", initialStock: 2 },
        ],
      },
      TODAY,
    );
    const p = getProduct(db, id, { includeArchivedVariants: true })!;
    expect(p.name).toBe("Oxford Milano II");
    expect(p.variants.map((v) => [variantLabel(v), v.stock, Boolean(v.archivedAt)])).toEqual([
      ["Preto · 40", 3, false],
      ["Preto · 42", 2, false],
      ["Preto · 41", 3, true],
    ]);
    // Marrom 41 nunca teve movimento além do inicial: some de vez.
    expect(p.variants.find((v) => v.id === m41.id)).toBeUndefined();
  });

  it("calcula margem, lista, filtra e resume o catálogo", () => {
    expect(marginInfo(18000, 59000)).toMatchObject({ profitCents: 41000 });
    expect(marginInfo(18000, 59000)!.marginPct).toBeCloseTo(69.49, 1);
    expect(marginInfo(null, 100)).toBeNull();
    const id = oxford();
    createProduct(db, { category: "cinto", name: "Cinto Dupla Face", costCents: 4000, priceCents: 15000, variants: [{ size: "95", initialStock: 5 }] }, TODAY);
    expect(listProducts(db).map((r) => r.name)).toEqual(["Cinto Dupla Face", "Oxford Milano"]);
    expect(listProducts(db, { category: "sapato" })[0]).toMatchObject({ id, variantCount: 3, totalStock: 4, colors: "Preto, Marrom", sizes: "40, 41" });
    expect(listProducts(db, { q: "marrom" }).map((r) => r.id)).toEqual([id]);
    expect(listProducts(db, { lowStock: true }).map((r) => r.id)).toEqual([id]);
    expect(catalogOverview(db)).toEqual({
      products: 2,
      pieces: 9,
      stockCostCents: 4 * 18000 + 5 * 4000,
      stockPriceCents: 4 * 59000 + 5 * 15000,
      lowVariants: 1,
      outVariants: 1,
    });
    setProductArchived(db, id, true);
    expect(listProducts(db).map((r) => r.name)).toEqual(["Cinto Dupla Face"]);
    expect(listProducts(db, { status: "inativos" }).map((r) => r.id)).toEqual([id]);
    expect(catalogOptions(db).map((o) => o.productName)).toEqual(["Cinto Dupla Face"]);
  });
});

describe("estoque", () => {
  it("entrada, saída e ajuste por contagem; desfazer movimentação", () => {
    const id = oxford();
    const v = getProduct(db, id)!.variants[0];
    addStockMovement(db, { variantId: v.id, kind: "entrada", quantity: 5, date: TODAY, note: "Lote dezembro" });
    addStockMovement(db, { variantId: v.id, kind: "saida", quantity: 1, date: TODAY, note: "Defeito" });
    expect(getProduct(db, id)!.variants[0].stock).toBe(7);
    const adj = addStockMovement(db, { variantId: v.id, kind: "ajuste", quantity: 6, date: TODAY });
    expect(getProduct(db, id)!.variants[0].stock).toBe(6);
    expect(() => addStockMovement(db, { variantId: v.id, kind: "ajuste", quantity: 6, date: TODAY })).toThrow(DomainError);
    expect(fieldErrors(() => addStockMovement(db, { variantId: v.id, kind: "entrada", quantity: 0, date: "" }))).toHaveProperty("quantity");
    deleteStockMovement(db, adj);
    expect(getProduct(db, id)!.variants[0].stock).toBe(7);
    expect(listMovements(db, { productId: id }).map((m) => [m.kind, m.quantity])).toEqual([
      ["saida", -1],
      ["entrada", 5],
      ["inicial", 1],
      ["inicial", 3],
    ]);
  });

  it("lista variações com estoque baixo ou zerado", () => {
    oxford();
    expect(listStock(db, { level: "zerado" }).map((r) => variantLabel(r))).toEqual(["Marrom · 41"]);
    expect(listStock(db, { level: "baixo" }).map((r) => variantLabel(r))).toEqual(["Preto · 41", "Marrom · 41"]);
  });
});

describe("pedidos de clientes ligados ao catálogo", () => {
  it("compra dá baixa, desejo não, e mudar situação ou excluir o pedido devolve o estoque", () => {
    const id = oxford();
    const [p40, , m41] = getProduct(db, id)!.variants;
    const c = createCustomer(db, { name: "Gabriel" }, TODAY);
    // Tipo enviado errado é corrigido pela categoria do produto.
    const sale = createOrder(db, {
      customerId: c,
      orderDate: TODAY,
      status: "entregue",
      items: [
        { productType: "cinto", variantId: p40.id, description: "Oxford Milano Preto 40", quantity: 2, unitPriceCents: 59000 },
        { productType: "cinto", quantity: 1, unitPriceCents: 10000 },
      ],
    });
    expect(getOrder(db, sale)!.items[0]).toMatchObject({ productType: "sapato", productId: id, variantId: p40.id });
    expect(getOrder(db, sale)!.items[1]).toMatchObject({ productType: "cinto", productId: null, variantId: null });
    expect(stockOf(id)["Preto · 40"]).toBe(1);

    const wish = createOrder(db, { customerId: c, orderDate: TODAY, status: "desejado", items: [{ productType: "sapato", variantId: m41.id, quantity: 1, unitPriceCents: null }] });
    expect(stockOf(id)["Marrom · 41"]).toBe(0);
    expect(listStock(db).find((r) => r.variantId === m41.id)!.wishedQty).toBe(1);
    expect(listProducts(db)[0]).toMatchObject({ soldQty: 2, wishedQty: 1 });

    // Chegou: vira em andamento e sai do estoque (fica negativo até lançar a entrada).
    updateOrder(db, wish, { customerId: c, orderDate: TODAY, status: "desejado", items: [{ productType: "sapato", variantId: m41.id, quantity: 1, unitPriceCents: 59000 }] });
    setOrderStatus(db, wish, "em_andamento");
    expect(stockOf(id)["Marrom · 41"]).toBe(-1);
    setOrderStatus(db, wish, "desejado");
    expect(stockOf(id)["Marrom · 41"]).toBe(0);

    // Editar a quantidade refaz a baixa; excluir devolve.
    updateOrder(db, sale, { customerId: c, orderDate: TODAY, status: "entregue", items: [{ productType: "sapato", variantId: p40.id, quantity: 1, unitPriceCents: 59000 }] });
    expect(stockOf(id)["Preto · 40"]).toBe(2);
    expect(productOrders(db, id).map((l) => [l.status, l.quantity])).toEqual([
      ["desejado", 1],
      ["entregue", 1],
    ]);
    const saleMov = listMovements(db, { productId: id }).find((m) => m.kind === "venda")!;
    expect(saleMov).toMatchObject({ quantity: -1, customerName: "Gabriel" });
    expect(() => deleteStockMovement(db, saleMov.id)).toThrow(DomainError);
    deleteOrder(db, sale);
    expect(stockOf(id)["Preto · 40"]).toBe(3);

    // Produto em pedido não pode ser excluído, só desativado.
    expect(() => deleteProduct(db, id)).toThrow(DomainError);
    expect(fieldErrors(() => createOrder(db, { customerId: c, orderDate: TODAY, status: "entregue", items: [{ productType: "", variantId: 9999, quantity: 1, unitPriceCents: 1 }] }))).toHaveProperty("items.0.variantId");
  });

  it("pedidos antigos sem vínculo continuam funcionando", () => {
    const c = createCustomer(db, { name: "Ana" }, TODAY);
    const id = createOrder(db, { customerId: c, orderDate: TODAY, status: "entregue", items: [{ productType: "mochila", description: "Mochila preta", quantity: 1, unitPriceCents: 38000 }] });
    expect(getOrder(db, id)!.items[0]).toMatchObject({ productType: "mochila", productId: null, variantId: null });
  });
});

describe("fotos", () => {
  const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

  it("guarda, escolhe capa, apaga e recusa arquivos que não são imagem", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fotos-"));
    const id = oxford();
    const a = addPhoto(db, id, JPG, "image/jpeg", dir);
    const b = addPhoto(db, id, PNG, "image/png", dir);
    expect(fs.readdirSync(dir)).toHaveLength(2);
    setCoverPhoto(db, b);
    expect(getProduct(db, id)!.photos.map((p) => p.id)).toEqual([b, a]);
    expect(listProducts(db)[0].coverPhotoId).toBe(b);
    expect(() => addPhoto(db, id, Buffer.from("<svg></svg>"), "image/svg+xml", dir)).toThrow(DomainError);
    deletePhoto(db, b, dir);
    expect(fs.readdirSync(dir)).toHaveLength(1);
    expect(deleteProduct(db, id)).toHaveLength(1);
  });
});
