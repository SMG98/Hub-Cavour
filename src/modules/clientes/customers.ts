import type { DB } from "@/db/client";
import { PRODUCT_TYPES, type OrderStatus, type ProductType } from "@/db/schema";
import { isValidISODate } from "@/lib/dates";
import { invalid, NotFoundError, cleanMultiline, cleanText, nowISO } from "@/lib/errors";

export type Customer = {
  id: number;
  name: string;
  birthDate: string | null;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  address: string | null;
  company: string | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
};

export type CustomerInput = {
  name: unknown;
  birthDate?: unknown;
  phone?: unknown;
  email?: unknown;
  instagram?: unknown;
  address?: unknown;
  company?: unknown;
  notes?: unknown;
};

const SELECT = `SELECT id, name, birth_date AS birthDate, phone, email, instagram, address, company, notes,
  archived_at AS archivedAt, created_at AS createdAt FROM customers`;

function normalize(input: CustomerInput, today: string) {
  const errors: Record<string, string> = {};
  const name = cleanText(input.name, 120);
  if (!name) errors.name = "Informe o nome do cliente.";
  const birthDate = cleanText(input.birthDate, 10);
  if (birthDate && (!isValidISODate(birthDate) || birthDate > today || birthDate < "1900-01-01"))
    errors.birthDate = "Data de nascimento inválida.";
  const email = cleanText(input.email, 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "E-mail inválido.";
  const phone = cleanText(input.phone, 40);
  if (phone && !/^[\d\s()+\-.]{8,}$/.test(phone)) errors.phone = "Telefone inválido.";
  let instagram = cleanText(input.instagram, 60);
  if (instagram) {
    instagram = instagram.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/.*$/, "").replace(/^@+/, "");
    if (!/^[A-Za-z0-9._]{1,30}$/.test(instagram)) errors.instagram = "Instagram inválido. Ex.: @cliente";
  }
  if (Object.keys(errors).length) throw invalid(errors);
  return {
    name: name!,
    birthDate,
    phone,
    email,
    instagram: instagram || null,
    address: cleanMultiline(input.address, 500),
    company: cleanText(input.company, 120),
    notes: cleanMultiline(input.notes),
  };
}

export function createCustomer(db: DB, input: CustomerInput, today: string): number {
  const c = normalize(input, today);
  const r = db.$client
    .prepare(
      `INSERT INTO customers (name, birth_date, phone, email, instagram, address, company, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(c.name, c.birthDate, c.phone, c.email, c.instagram, c.address, c.company, c.notes);
  return Number(r.lastInsertRowid);
}

export function updateCustomer(db: DB, id: number, input: CustomerInput, today: string) {
  const c = normalize(input, today);
  const r = db.$client
    .prepare(
      `UPDATE customers SET name = ?, birth_date = ?, phone = ?, email = ?, instagram = ?, address = ?,
         company = ?, notes = ?, updated_at = ? WHERE id = ?`,
    )
    .run(c.name, c.birthDate, c.phone, c.email, c.instagram, c.address, c.company, c.notes, nowISO(), id);
  if (!r.changes) throw new NotFoundError("Cliente não encontrado.");
}

export function setCustomerArchived(db: DB, id: number, archived: boolean) {
  const r = db.$client
    .prepare("UPDATE customers SET archived_at = ?, updated_at = ? WHERE id = ?")
    .run(archived ? nowISO() : null, nowISO(), id);
  if (!r.changes) throw new NotFoundError("Cliente não encontrado.");
}

export function getCustomer(db: DB, id: number): Customer | undefined {
  return db.$client.prepare(`${SELECT} WHERE id = ?`).get(id) as Customer | undefined;
}

/** Idade completa em `today` (ambos `YYYY-MM-DD`). */
export function ageOn(birthDate: string, today: string): number {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** Quantidade de produtos por tipo, separada por situação do pedido. */
export type ProductCounts = Record<OrderStatus, Record<ProductType, number>>;

function emptyCounts(): ProductCounts {
  const zero = () => Object.fromEntries(PRODUCT_TYPES.map((p) => [p, 0])) as Record<ProductType, number>;
  return { entregue: zero(), em_andamento: zero(), desejado: zero() };
}

export function productCountsForCustomer(db: DB, customerId: number): ProductCounts {
  const rows = db.$client
    .prepare(
      `SELECT o.status, i.product_type AS productType, SUM(i.quantity) AS qty
       FROM customer_order_items i JOIN customer_orders o ON o.id = i.order_id
       WHERE o.customer_id = ? GROUP BY o.status, i.product_type`,
    )
    .all(customerId) as { status: OrderStatus; productType: ProductType; qty: number }[];
  const out = emptyCounts();
  for (const r of rows) out[r.status][r.productType] = r.qty;
  return out;
}

export type CustomerListRow = Customer & {
  purchasedItems: number;
  inProgressItems: number;
  wishedItems: number;
  spentCents: number;
  lastPurchaseDate: string | null;
};

/** Diretório de clientes com totais de compras, pedidos em andamento e desejos. */
export function listCustomers(db: DB, opts: { q?: string | null; includeArchived?: boolean }): CustomerListRow[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (!opts.includeArchived) where.push("c.archived_at IS NULL");
  if (opts.q) {
    const like = `%${opts.q.replace(/[\\%_]/g, (ch) => "\\" + ch)}%`;
    where.push(
      `(c.name LIKE ? ESCAPE '\\' OR c.phone LIKE ? ESCAPE '\\' OR c.email LIKE ? ESCAPE '\\'
        OR c.company LIKE ? ESCAPE '\\' OR c.instagram LIKE ? ESCAPE '\\')`,
    );
    args.push(like, like, like, like, like);
  }
  return db.$client
    .prepare(
      `WITH items AS (
         SELECT o.customer_id, o.status, SUM(i.quantity) AS qty
         FROM customer_order_items i JOIN customer_orders o ON o.id = i.order_id
         GROUP BY o.customer_id, o.status
       )
       SELECT c.id, c.name, c.birth_date AS birthDate, c.phone, c.email, c.instagram, c.address, c.company, c.notes,
         c.archived_at AS archivedAt, c.created_at AS createdAt,
         COALESCE((SELECT qty FROM items WHERE customer_id = c.id AND status = 'entregue'), 0) AS purchasedItems,
         COALESCE((SELECT qty FROM items WHERE customer_id = c.id AND status = 'em_andamento'), 0) AS inProgressItems,
         COALESCE((SELECT qty FROM items WHERE customer_id = c.id AND status = 'desejado'), 0) AS wishedItems,
         COALESCE((SELECT SUM(total_cents) FROM customer_orders o
            WHERE o.customer_id = c.id AND o.status IN ('entregue', 'em_andamento')), 0) AS spentCents,
         (SELECT MAX(order_date) FROM customer_orders o
            WHERE o.customer_id = c.id AND o.status IN ('entregue', 'em_andamento')) AS lastPurchaseDate
       FROM customers c
       ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY c.archived_at IS NOT NULL, c.name COLLATE NOCASE`,
    )
    .all(...args) as CustomerListRow[];
}

/** Clientes ativos que fazem aniversário no mês (`MM`), em ordem de dia. */
export function birthdaysInMonth(db: DB, month: string) {
  return db.$client
    .prepare(
      `SELECT id, name, birth_date AS birthDate, phone FROM customers
       WHERE archived_at IS NULL AND birth_date IS NOT NULL AND substr(birth_date, 6, 2) = ?
       ORDER BY substr(birth_date, 9, 2), name COLLATE NOCASE`,
    )
    .all(month) as Pick<Customer, "id" | "name" | "birthDate" | "phone">[];
}

export function listActiveCustomers(db: DB): Pick<Customer, "id" | "name">[] {
  return db.$client
    .prepare("SELECT id, name FROM customers WHERE archived_at IS NULL ORDER BY name COLLATE NOCASE")
    .all() as Pick<Customer, "id" | "name">[];
}

/** Link do WhatsApp a partir do telefone (assume Brasil se faltar o 55). */
export function whatsappUrl(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits.length <= 11 ? "55" + digits : digits}`;
}

/** Números para o cartão da visão geral: clientes ativos, pedidos em andamento e produtos desejados. */
export function customerOverview(db: DB) {
  return db.$client
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM customers WHERE archived_at IS NULL) AS customers,
         (SELECT COUNT(*) FROM customer_orders WHERE status = 'em_andamento') AS inProgress,
         (SELECT COALESCE(SUM(i.quantity), 0) FROM customer_order_items i
            JOIN customer_orders o ON o.id = i.order_id WHERE o.status = 'desejado') AS wished`,
    )
    .get() as { customers: number; inProgress: number; wished: number };
}
