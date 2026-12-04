import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/**
 * Convenções
 * - Valores monetários em centavos inteiros (`*_cents`).
 * - Datas de negócio como texto ISO `YYYY-MM-DD` (fuso America/Sao_Paulo).
 * - Carimbos de criação/alteração como ISO 8601 UTC.
 * - Registros de negócio não são apagados fisicamente quando há histórico:
 *   usamos `archived_at` (cadastros) e `voided_at` (lançamentos).
 */

const createdAt = () =>
  text("created_at")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);
const updatedAt = () =>
  text("updated_at")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["owner"] }).notNull().default("owner"),
  createdAt: createdAt(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: updatedAt(),
});

/** Tipos de despesa. Tabela para permitir novos tipos no futuro. */
export const expenseTypes = sqliteTable("expense_types", {
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const categories = sqliteTable(
  "categories",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    /** Identificador estável das categorias semeadas; garante seed idempotente mesmo após renomear. */
    seedKey: text("seed_key").unique(),
    archivedAt: text("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("categories_name_nocase").on(sql`${t.name} COLLATE NOCASE`)],
);

export const suppliers = sqliteTable(
  "suppliers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    contactName: text("contact_name"),
    phone: text("phone"),
    email: text("email"),
    notes: text("notes"),
    archivedAt: text("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("suppliers_name").on(t.name)],
);

export const PAYMENT_METHODS = [
  "pix",
  "boleto",
  "transferencia",
  "cartao",
  "dinheiro",
  "outra",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Conta a pagar: pedido ou dívida com fornecedor. */
export const payables = sqliteTable(
  "payables",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    supplierId: integer("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    orderDate: text("order_date").notNull(),
    paymentMethod: text("payment_method", { enum: PAYMENT_METHODS }).notNull(),
    reference: text("reference"),
    notes: text("notes"),
    defaultExpenseTypeId: text("default_expense_type_id").references(() => expenseTypes.id, {
      onDelete: "restrict",
    }),
    defaultCategoryId: integer("default_category_id").references(() => categories.id, {
      onDelete: "restrict",
    }),
    totalCents: integer("total_cents").notNull(),
    idempotencyKey: text("idempotency_key").unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("payables_supplier").on(t.supplierId),
    check("payables_total_positive", sql`${t.totalCents} > 0`),
  ],
);

export const payableItems = sqliteTable(
  "payable_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    payableId: integer("payable_id")
      .notNull()
      .references(() => payables.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    description: text("description").notNull(),
    /** Quantidade em milésimos (1 unidade = 1000), permitindo até 3 casas decimais. */
    quantityMilli: integer("quantity_milli").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
  },
  (t) => [
    index("payable_items_payable").on(t.payableId),
    check("payable_items_qty_positive", sql`${t.quantityMilli} > 0`),
    check("payable_items_price_positive", sql`${t.unitPriceCents} > 0`),
  ],
);

export const installments = sqliteTable(
  "installments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    payableId: integer("payable_id")
      .notNull()
      .references(() => payables.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    dueDate: text("due_date").notNull(),
    amountCents: integer("amount_cents").notNull(),
  },
  (t) => [
    index("installments_payable").on(t.payableId),
    index("installments_due").on(t.dueDate),
    check("installments_amount_positive", sql`${t.amountCents} > 0`),
  ],
);

export const supplierPayments = sqliteTable(
  "supplier_payments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    installmentId: integer("installment_id")
      .notNull()
      .references(() => installments.id, { onDelete: "restrict" }),
    payableId: integer("payable_id")
      .notNull()
      .references(() => payables.id, { onDelete: "restrict" }),
    supplierId: integer("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    paidDate: text("paid_date").notNull(),
    amountCents: integer("amount_cents").notNull(),
    method: text("method", { enum: PAYMENT_METHODS }).notNull(),
    expenseTypeId: text("expense_type_id")
      .notNull()
      .references(() => expenseTypes.id, { onDelete: "restrict" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    notes: text("notes"),
    /** Chave única do envio do formulário: reenvios devolvem o mesmo pagamento. */
    idempotencyKey: text("idempotency_key").notNull().unique(),
    voidedAt: text("voided_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("supplier_payments_installment").on(t.installmentId),
    index("supplier_payments_payable").on(t.payableId),
    check("supplier_payments_amount_positive", sql`${t.amountCents} > 0`),
  ],
);

/** Histórico de correções de pagamentos a fornecedor. */
export const supplierPaymentRevisions = sqliteTable(
  "supplier_payment_revisions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    supplierPaymentId: integer("supplier_payment_id")
      .notNull()
      .references(() => supplierPayments.id, { onDelete: "cascade" }),
    action: text("action", { enum: ["created", "updated", "voided"] }).notNull(),
    /** JSON com os valores do pagamento após a ação. */
    snapshot: text("snapshot").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("supplier_payment_revisions_payment").on(t.supplierPaymentId)],
);

export const MOVEMENT_KINDS = ["entrada", "despesa", "pro_labore"] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

/** Livro-caixa único: fonte de todos os saldos e totais. */
export const cashMovements = sqliteTable(
  "cash_movements",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    kind: text("kind", { enum: MOVEMENT_KINDS }).notNull(),
    date: text("date").notNull(),
    /** Sempre positivo; a direção vem de `kind`. */
    amountCents: integer("amount_cents").notNull(),
    description: text("description").notNull(),
    expenseTypeId: text("expense_type_id").references(() => expenseTypes.id, {
      onDelete: "restrict",
    }),
    categoryId: integer("category_id").references(() => categories.id, { onDelete: "restrict" }),
    /** Mês de referência opcional do pró-labore (`YYYY-MM`). */
    referenceMonth: text("reference_month"),
    supplierId: integer("supplier_id").references(() => suppliers.id, { onDelete: "restrict" }),
    /** Vínculo 1:1 com o pagamento a fornecedor que gerou esta despesa. */
    supplierPaymentId: integer("supplier_payment_id")
      .unique()
      .references(() => supplierPayments.id, { onDelete: "restrict" }),
    idempotencyKey: text("idempotency_key").unique(),
    voidedAt: text("voided_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("cash_movements_date").on(t.date),
    check("cash_movements_amount_positive", sql`${t.amountCents} > 0`),
    check(
      "cash_movements_expense_fields",
      sql`(${t.kind} = 'despesa' AND ${t.expenseTypeId} IS NOT NULL AND ${t.categoryId} IS NOT NULL)
        OR (${t.kind} <> 'despesa' AND ${t.expenseTypeId} IS NULL AND ${t.categoryId} IS NULL)`,
    ),
  ],
);
