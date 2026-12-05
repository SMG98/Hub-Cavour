import type { DB } from "@/db/client";
import type { ProductType, StockMovementKind } from "@/db/schema";
import { isValidISODate } from "@/lib/dates";
import { DomainError, invalid, cleanText } from "@/lib/errors";

const MAX_QTY = 100_000;

/** Recalcula o saldo guardado das variações a partir das movimentações. */
export function recomputeStock(db: DB, variantIds: Iterable<number>) {
  const stmt = db.$client.prepare(
    "UPDATE product_variants SET stock = (SELECT COALESCE(SUM(quantity), 0) FROM stock_movements WHERE variant_id = ?) WHERE id = ?",
  );
  for (const id of new Set(variantIds)) stmt.run(id, id);
}

export type ManualMovementInput = {
  variantId: number | null;
  kind: string;
  /** entrada/saida: quantidade movimentada; ajuste: quantidade contada na prateleira. */
  quantity: number | null;
  date: string;
  note?: string | null;
};

/** Entrada de mercadoria, saída avulsa (perda, brinde, defeito) ou ajuste por contagem. */
export function addStockMovement(db: DB, input: ManualMovementInput): number {
  const errors: Record<string, string> = {};
  const variant = input.variantId
    ? (db.$client.prepare("SELECT id, stock FROM product_variants WHERE id = ?").get(input.variantId) as { id: number; stock: number } | undefined)
    : undefined;
  if (!variant) errors.variantId = "Escolha a variação.";
  const kind = input.kind as StockMovementKind;
  if (!["entrada", "saida", "ajuste"].includes(kind)) errors.kind = "Escolha o tipo de movimentação.";
  const q = input.quantity;
  const minQty = kind === "ajuste" ? 0 : 1;
  if (q == null || !Number.isInteger(q) || q < minQty || q > MAX_QTY)
    errors.quantity = kind === "ajuste" ? "Informe quantas peças você contou (0 ou mais)." : "Informe uma quantidade inteira maior que zero.";
  if (!isValidISODate(input.date)) errors.date = "Informe a data.";
  if (Object.keys(errors).length) throw invalid(errors);

  const delta = kind === "entrada" ? q! : kind === "saida" ? -q! : q! - variant!.stock;
  if (delta === 0) throw new DomainError("A contagem é igual ao estoque atual. Nada a ajustar.");
  return db.$client.transaction(() => {
    const r = db.$client
      .prepare("INSERT INTO stock_movements (variant_id, kind, quantity, date, note) VALUES (?, ?, ?, ?, ?)")
      .run(variant!.id, kind, delta, input.date, cleanText(input.note, 200));
    recomputeStock(db, [variant!.id]);
    return Number(r.lastInsertRowid);
  })();
}

/** Desfaz uma movimentação manual (as de venda saem editando o pedido). */
export function deleteStockMovement(db: DB, id: number) {
  const m = db.$client.prepare("SELECT variant_id AS variantId, order_id AS orderId FROM stock_movements WHERE id = ?").get(id) as
    | { variantId: number; orderId: number | null }
    | undefined;
  if (!m) throw new DomainError("Movimentação não encontrada.");
  if (m.orderId) throw new DomainError("Esta saída veio de um pedido. Para desfazer, edite ou exclua o pedido.");
  db.$client.transaction(() => {
    db.$client.prepare("DELETE FROM stock_movements WHERE id = ?").run(id);
    recomputeStock(db, [m.variantId]);
  })();
}

/**
 * Mantém a baixa de estoque do pedido em dia: pedidos comprados ou em andamento tiram as peças
 * das variações do catálogo; desejos não mexem no estoque. Rodar depois de criar, editar ou mudar a situação.
 */
export function syncOrderStock(db: DB, orderId: number) {
  const before = (db.$client.prepare("SELECT variant_id AS v FROM stock_movements WHERE order_id = ?").all(orderId) as { v: number }[]).map((r) => r.v);
  db.$client.prepare("DELETE FROM stock_movements WHERE order_id = ?").run(orderId);
  const order = db.$client.prepare("SELECT status, order_date AS date FROM customer_orders WHERE id = ?").get(orderId) as
    | { status: string; date: string }
    | undefined;
  const after: number[] = [];
  if (order && order.status !== "desejado") {
    const items = db.$client
      .prepare("SELECT variant_id AS v, SUM(quantity) AS q FROM customer_order_items WHERE order_id = ? AND variant_id IS NOT NULL GROUP BY variant_id")
      .all(orderId) as { v: number; q: number }[];
    const ins = db.$client.prepare("INSERT INTO stock_movements (variant_id, kind, quantity, date, order_id) VALUES (?, 'venda', ?, ?, ?)");
    for (const it of items) {
      ins.run(it.v, -it.q, order.date, orderId);
      after.push(it.v);
    }
  }
  recomputeStock(db, [...before, ...after]);
}

export type MovementRow = {
  id: number;
  variantId: number;
  productId: number;
  productName: string;
  color: string | null;
  size: string | null;
  kind: StockMovementKind;
  quantity: number;
  date: string;
  note: string | null;
  orderId: number | null;
  customerName: string | null;
};

export function listMovements(db: DB, opts: { productId?: number; limit?: number } = {}): MovementRow[] {
  return db.$client
    .prepare(
      `SELECT m.id, m.variant_id AS variantId, p.id AS productId, p.name AS productName, v.color, v.size, m.kind, m.quantity,
         m.date, m.note, m.order_id AS orderId, c.name AS customerName
       FROM stock_movements m
       JOIN product_variants v ON v.id = m.variant_id
       JOIN products p ON p.id = v.product_id
       LEFT JOIN customer_orders o ON o.id = m.order_id
       LEFT JOIN customers c ON c.id = o.customer_id
       ${opts.productId ? "WHERE p.id = ?" : ""}
       ORDER BY m.date DESC, m.id DESC
       LIMIT ?`,
    )
    .all(...(opts.productId ? [opts.productId] : []), opts.limit ?? 50) as MovementRow[];
}

export type StockRow = {
  variantId: number;
  productId: number;
  productName: string;
  category: ProductType;
  sku: string | null;
  color: string | null;
  size: string | null;
  stock: number;
  lowStockThreshold: number;
  costCents: number | null;
  priceCents: number | null;
  wishedQty: number;
};

export type StockLevel = "zerado" | "baixo" | "ok";

export function stockLevel(stock: number, threshold: number): StockLevel {
  if (stock <= 0) return "zerado";
  if (threshold > 0 && stock <= threshold) return "baixo";
  return "ok";
}

/** Todas as variações ativas de produtos ativos, com quantos clientes estão esperando cada uma. */
export function listStock(db: DB, f: { q?: string | null; category?: ProductType | null; level?: "baixo" | "zerado" | null } = {}): StockRow[] {
  const where = ["p.archived_at IS NULL", "v.archived_at IS NULL"];
  const args: unknown[] = [];
  if (f.category) {
    where.push("p.category = ?");
    args.push(f.category);
  }
  if (f.q) {
    const like = `%${f.q.replace(/[\\%_]/g, (ch) => "\\" + ch)}%`;
    where.push("(p.name LIKE ? ESCAPE '\\' OR v.sku LIKE ? ESCAPE '\\' OR v.color LIKE ? ESCAPE '\\' OR v.size LIKE ? ESCAPE '\\')");
    args.push(like, like, like, like);
  }
  const rows = db.$client
    .prepare(
      `SELECT v.id AS variantId, p.id AS productId, p.name AS productName, p.category, v.sku, v.color, v.size, v.stock,
         p.low_stock_threshold AS lowStockThreshold, p.cost_cents AS costCents, p.price_cents AS priceCents,
         (SELECT COALESCE(SUM(i.quantity), 0) FROM customer_order_items i JOIN customer_orders o ON o.id = i.order_id
            WHERE i.variant_id = v.id AND o.status = 'desejado') AS wishedQty
       FROM product_variants v JOIN products p ON p.id = v.product_id
       WHERE ${where.join(" AND ")}
       ORDER BY p.category, p.name COLLATE NOCASE, v.position`,
    )
    .all(...args) as StockRow[];
  if (f.level === "zerado") return rows.filter((r) => r.stock <= 0);
  if (f.level === "baixo") return rows.filter((r) => stockLevel(r.stock, r.lowStockThreshold) !== "ok");
  return rows;
}
