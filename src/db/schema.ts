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

// ---------------------------------------------------------------------------
// Clientes

export const customers = sqliteTable(
  "customers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    /** `YYYY-MM-DD`, opcional. */
    birthDate: text("birth_date"),
    phone: text("phone"),
    email: text("email"),
    instagram: text("instagram"),
    address: text("address"),
    company: text("company"),
    notes: text("notes"),
    archivedAt: text("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("customers_name").on(t.name)],
);

export const PRODUCT_TYPES = ["sapato", "cinto", "carteira", "mochila", "mala_de_terno"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

/** entregue = já comprou; em_andamento = está comprando; desejado = quer, mas não havia estoque. */
export const ORDER_STATUSES = ["entregue", "em_andamento", "desejado"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const SALES_CHANNELS = ["site", "whatsapp", "instagram", "b2c", "outro"] as const;
export type SalesChannel = (typeof SALES_CHANNELS)[number];

/** Pedido do cliente: um ou mais produtos num mesmo dia. */
export const customerOrders = sqliteTable(
  "customer_orders",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    orderDate: text("order_date").notNull(),
    status: text("status", { enum: ORDER_STATUSES }).notNull(),
    channel: text("channel", { enum: SALES_CHANNELS }),
    notes: text("notes"),
    /** Soma dos itens com preço. Pode ser zero em desejos sem preço. */
    totalCents: integer("total_cents").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("customer_orders_customer").on(t.customerId),
    index("customer_orders_status").on(t.status),
    check("customer_orders_total_nonneg", sql`${t.totalCents} >= 0`),
  ],
);

export const customerOrderItems = sqliteTable(
  "customer_order_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderId: integer("order_id")
      .notNull()
      .references(() => customerOrders.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    productType: text("product_type", { enum: PRODUCT_TYPES }).notNull(),
    description: text("description"),
    quantity: integer("quantity").notNull(),
    /** Opcional em desejos; obrigatório em compras. */
    unitPriceCents: integer("unit_price_cents"),
    totalCents: integer("total_cents").notNull().default(0),
    /** Vínculo opcional com o catálogo. Itens antigos (só texto) ficam sem vínculo. */
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    variantId: integer("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
  },
  (t) => [
    index("customer_order_items_order").on(t.orderId),
    index("customer_order_items_product").on(t.productId),
    index("customer_order_items_variant").on(t.variantId),
    check("customer_order_items_qty_positive", sql`${t.quantity} > 0`),
  ],
);

// ---------------------------------------------------------------------------
// Produtos (catálogo da marca)

/** Produto da marca. A categoria usa os mesmos tipos dos pedidos de clientes. */
export const products = sqliteTable(
  "products",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    category: text("category", { enum: PRODUCT_TYPES }).notNull(),
    name: text("name").notNull(),
    /** Código interno (ex.: SAP-0001). Único, sem diferenciar maiúsculas. */
    sku: text("sku").notNull(),
    collection: text("collection"),
    material: text("material"),
    description: text("description"),
    supplierId: integer("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    costCents: integer("cost_cents"),
    priceCents: integer("price_cents"),
    /** Avisa "estoque baixo" quando uma variação tem esta quantidade ou menos. */
    lowStockThreshold: integer("low_stock_threshold").notNull().default(1),
    archivedAt: text("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("products_sku_nocase").on(sql`${t.sku} COLLATE NOCASE`),
    index("products_category").on(t.category),
    check("products_cost_nonneg", sql`${t.costCents} IS NULL OR ${t.costCents} >= 0`),
    check("products_price_nonneg", sql`${t.priceCents} IS NULL OR ${t.priceCents} >= 0`),
    check("products_threshold_nonneg", sql`${t.lowStockThreshold} >= 0`),
  ],
);

/** Variação vendável: cor + tamanho/numeração. Produto sem grade tem uma variação "Único". */
export const productVariants = sqliteTable(
  "product_variants",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    color: text("color"),
    size: text("size"),
    sku: text("sku"),
    /** Saldo atual = soma das movimentações. Guardado para listar rápido; pode ficar negativo. */
    stock: integer("stock").notNull().default(0),
    archivedAt: text("archived_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("product_variants_product").on(t.productId),
    uniqueIndex("product_variants_sku_nocase").on(sql`${t.sku} COLLATE NOCASE`),
  ],
);

export const productPhotos = sqliteTable(
  "product_photos",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** Nome do arquivo na pasta de fotos (gerado pelo sistema). */
    fileName: text("file_name").notNull().unique(),
    /** 0 = capa. */
    position: integer("position").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("product_photos_product").on(t.productId)],
);

/**
 * inicial = estoque informado no cadastro; entrada = chegou mercadoria; saida = perda, brinde, defeito;
 * ajuste = correção por contagem; venda = gerada pelos pedidos de clientes (comprado ou em andamento).
 */
export const STOCK_MOVEMENT_KINDS = ["inicial", "entrada", "saida", "ajuste", "venda"] as const;
export type StockMovementKind = (typeof STOCK_MOVEMENT_KINDS)[number];

export const stockMovements = sqliteTable(
  "stock_movements",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    variantId: integer("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: STOCK_MOVEMENT_KINDS }).notNull(),
    /** Positivo entra, negativo sai. */
    quantity: integer("quantity").notNull(),
    date: text("date").notNull(),
    note: text("note"),
    orderId: integer("order_id").references(() => customerOrders.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("stock_movements_variant").on(t.variantId),
    index("stock_movements_order").on(t.orderId),
    check("stock_movements_nonzero", sql`${t.quantity} <> 0`),
  ],
);
