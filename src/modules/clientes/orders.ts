import type { DB } from "@/db/client";
import {
  ORDER_STATUSES,
  PRODUCT_TYPES,
  SALES_CHANNELS,
  type OrderStatus,
  type ProductType,
  type SalesChannel,
} from "@/db/schema";
import { isValidISODate } from "@/lib/dates";
import { DomainError, invalid, NotFoundError, cleanMultiline, cleanText, nowISO } from "@/lib/errors";
import { MAX_AMOUNT_CENTS } from "@/modules/financeiro/ledger";
import { recomputeStock, syncOrderStock } from "@/modules/produtos/stock";

export type OrderItemInput = {
  productType: string;
  description?: string | null;
  quantity: number | null;
  unitPriceCents: number | null;
  /** Variação do catálogo (opcional). Define o tipo de produto e dá baixa no estoque. */
  variantId?: number | null;
};

export type OrderInput = {
  customerId: number | null;
  orderDate: string;
  status: string;
  channel?: string | null;
  notes?: string | null;
  items: OrderItemInput[];
};

export type OrderItem = {
  id: number;
  position: number;
  productType: ProductType;
  description: string | null;
  quantity: number;
  unitPriceCents: number | null;
  totalCents: number;
  productId: number | null;
  variantId: number | null;
};

export type Order = {
  id: number;
  customerId: number;
  customerName: string;
  orderDate: string;
  status: OrderStatus;
  channel: SalesChannel | null;
  notes: string | null;
  totalCents: number;
  items: OrderItem[];
};

const MAX_QTY = 10_000;

function normalize(db: DB, input: OrderInput, currentCustomerId?: number) {
  const errors: Record<string, string> = {};

  const customerId = Number(input.customerId);
  const customer =
    Number.isInteger(customerId) && customerId > 0
      ? (db.$client.prepare("SELECT id, archived_at AS archivedAt FROM customers WHERE id = ?").get(customerId) as
          | { id: number; archivedAt: string | null }
          | undefined)
      : undefined;
  if (!customer) errors.customerId = "Escolha o cliente.";
  else if (customer.archivedAt && currentCustomerId !== customer.id) errors.customerId = "Este cliente está arquivado.";

  if (!isValidISODate(input.orderDate)) errors.orderDate = "Informe a data.";
  const status = input.status as OrderStatus;
  if (!ORDER_STATUSES.includes(status)) errors.status = "Escolha a situação do pedido.";
  let channel: SalesChannel | null = null;
  if (input.channel) {
    if (SALES_CHANNELS.includes(input.channel as SalesChannel)) channel = input.channel as SalesChannel;
    else errors.channel = "Canal inválido.";
  }

  // Em compras o preço é obrigatório; em desejos é opcional (às vezes ainda não há preço).
  const priceRequired = status !== "desejado";
  const items: Omit<OrderItem, "id">[] = [];
  if (!input.items.length) errors.items = "Adicione pelo menos um produto.";
  const variantStmt = db.$client.prepare(
    `SELECT v.id, v.product_id AS productId, p.category FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id = ?`,
  );
  input.items.forEach((it, i) => {
    let ok = true;
    let link: { id: number; productId: number; category: ProductType } | undefined;
    if (it.variantId != null) {
      link = Number.isInteger(it.variantId) ? (variantStmt.get(it.variantId) as typeof link) : undefined;
      if (!link) {
        errors[`items.${i}.variantId`] = "Produto do catálogo não encontrado.";
        ok = false;
      } else it = { ...it, productType: link.category };
    }
    if (!PRODUCT_TYPES.includes(it.productType as ProductType)) {
      errors[`items.${i}.productType`] = "Escolha o produto.";
      ok = false;
    }
    if (!it.quantity || !Number.isInteger(it.quantity) || it.quantity <= 0 || it.quantity > MAX_QTY) {
      errors[`items.${i}.quantity`] = "Quantidade deve ser um número inteiro maior que zero.";
      ok = false;
    }
    const price = it.unitPriceCents;
    if (price == null) {
      if (priceRequired) {
        errors[`items.${i}.unitPrice`] = "Informe o preço.";
        ok = false;
      }
    } else if (!Number.isInteger(price) || price <= 0) {
      errors[`items.${i}.unitPrice`] = "Preço deve ser maior que zero.";
      ok = false;
    }
    if (ok) {
      items.push({
        position: i + 1,
        productType: it.productType as ProductType,
        description: cleanText(it.description, 200),
        quantity: it.quantity!,
        unitPriceCents: price ?? null,
        totalCents: price ? price * it.quantity! : 0,
        productId: link?.productId ?? null,
        variantId: link?.id ?? null,
      });
    }
  });
  const totalCents = items.reduce((s, it) => s + it.totalCents, 0);
  if (totalCents > MAX_AMOUNT_CENTS) errors.items = "Total acima do limite permitido.";

  if (Object.keys(errors).length) throw invalid(errors);
  return {
    customerId: customer!.id,
    orderDate: input.orderDate,
    status,
    channel,
    notes: cleanMultiline(input.notes),
    items,
    totalCents,
  };
}

function insertItems(db: DB, orderId: number, items: Omit<OrderItem, "id">[]) {
  const stmt = db.$client.prepare(
    `INSERT INTO customer_order_items (order_id, position, product_type, description, quantity, unit_price_cents, total_cents, product_id, variant_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const it of items)
    stmt.run(orderId, it.position, it.productType, it.description, it.quantity, it.unitPriceCents, it.totalCents, it.productId, it.variantId);
}

export function createOrder(db: DB, input: OrderInput): number {
  const o = normalize(db, input);
  return db.$client.transaction(() => {
    const r = db.$client
      .prepare(
        `INSERT INTO customer_orders (customer_id, order_date, status, channel, notes, total_cents)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(o.customerId, o.orderDate, o.status, o.channel, o.notes, o.totalCents);
    const id = Number(r.lastInsertRowid);
    insertItems(db, id, o.items);
    syncOrderStock(db, id);
    return id;
  })();
}

export function updateOrder(db: DB, id: number, input: OrderInput) {
  const current = getOrder(db, id);
  if (!current) throw new NotFoundError("Pedido não encontrado.");
  const o = normalize(db, input, current.customerId);
  db.$client.transaction(() => {
    db.$client
      .prepare(
        `UPDATE customer_orders SET customer_id = ?, order_date = ?, status = ?, channel = ?, notes = ?,
           total_cents = ?, updated_at = ? WHERE id = ?`,
      )
      .run(o.customerId, o.orderDate, o.status, o.channel, o.notes, o.totalCents, nowISO(), id);
    db.$client.prepare("DELETE FROM customer_order_items WHERE order_id = ?").run(id);
    insertItems(db, id, o.items);
    syncOrderStock(db, id);
  })();
}

/** Muda só a situação (ex.: desejo que chegou ao estoque vira "em andamento", depois "comprado"). */
export function setOrderStatus(db: DB, id: number, status: string) {
  if (!ORDER_STATUSES.includes(status as OrderStatus)) throw new DomainError("Situação inválida.");
  const current = getOrder(db, id);
  if (!current) throw new NotFoundError("Pedido não encontrado.");
  if (status !== "desejado" && current.items.some((i) => i.unitPriceCents == null))
    throw new DomainError("Informe o preço de todos os produtos antes de marcar como compra. Use “Editar”.");
  db.$client.transaction(() => {
    db.$client.prepare("UPDATE customer_orders SET status = ?, updated_at = ? WHERE id = ?").run(status, nowISO(), id);
    syncOrderStock(db, id);
  })();
}

export function deleteOrder(db: DB, id: number) {
  db.$client.transaction(() => {
    // As baixas de estoque do pedido somem junto (cascata); o saldo das variações é refeito.
    const variants = (db.$client.prepare("SELECT variant_id AS v FROM stock_movements WHERE order_id = ?").all(id) as { v: number }[]).map((r) => r.v);
    const r = db.$client.prepare("DELETE FROM customer_orders WHERE id = ?").run(id);
    if (!r.changes) throw new NotFoundError("Pedido não encontrado.");
    recomputeStock(db, variants);
  })();
}

function attachItems(db: DB, orders: Omit<Order, "items">[]): Order[] {
  if (!orders.length) return [];
  const ids = orders.map((o) => o.id);
  const rows = db.$client
    .prepare(
      `SELECT id, order_id AS orderId, position, product_type AS productType, description, quantity,
         unit_price_cents AS unitPriceCents, total_cents AS totalCents,
         product_id AS productId, variant_id AS variantId
       FROM customer_order_items WHERE order_id IN (${ids.map(() => "?").join(",")}) ORDER BY position`,
    )
    .all(...ids) as (OrderItem & { orderId: number })[];
  const byOrder = new Map<number, OrderItem[]>();
  for (const { orderId, ...it } of rows) {
    if (!byOrder.has(orderId)) byOrder.set(orderId, []);
    byOrder.get(orderId)!.push(it);
  }
  return orders.map((o) => ({ ...o, items: byOrder.get(o.id) ?? [] }));
}

const ORDER_SELECT = `SELECT o.id, o.customer_id AS customerId, c.name AS customerName, o.order_date AS orderDate,
  o.status, o.channel, o.notes, o.total_cents AS totalCents
  FROM customer_orders o JOIN customers c ON c.id = o.customer_id`;

export function getOrder(db: DB, id: number): Order | undefined {
  const o = db.$client.prepare(`${ORDER_SELECT} WHERE o.id = ?`).get(id) as Omit<Order, "items"> | undefined;
  return o ? attachItems(db, [o])[0] : undefined;
}

export function listOrders(db: DB, opts: { customerId?: number; status?: OrderStatus } = {}): Order[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (opts.customerId) {
    where.push("o.customer_id = ?");
    args.push(opts.customerId);
  }
  if (opts.status) {
    where.push("o.status = ?");
    args.push(opts.status);
  }
  const rows = db.$client
    .prepare(
      `${ORDER_SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY o.order_date DESC, o.id DESC`,
    )
    .all(...args) as Omit<Order, "items">[];
  return attachItems(db, rows);
}

/** Resumo do pedido em uma linha: "2× Sapato (Oxford 41), 1× Cinto". */
export function itemSummary(items: OrderItem[], labels: Record<ProductType, string>): string {
  return items
    .map((i) => `${i.quantity}× ${labels[i.productType]}${i.description ? ` (${i.description})` : ""}`)
    .join(", ");
}
