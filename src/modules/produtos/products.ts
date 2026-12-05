import type { DB } from "@/db/client";
import { PRODUCT_TYPES, type ProductType } from "@/db/schema";
import { invalid, NotFoundError, DomainError, cleanMultiline, cleanText, nowISO } from "@/lib/errors";
import { SKU_PREFIX } from "@/lib/labels";
import { MAX_AMOUNT_CENTS } from "@/modules/financeiro/ledger";
import { recomputeStock } from "./stock";

export type VariantInput = {
  id?: number | null;
  color?: string | null;
  size?: string | null;
  sku?: string | null;
  /** Só para variações novas: quantidade que já existe hoje. */
  initialStock?: number | null;
};

export type ProductInput = {
  category: string;
  name: string;
  sku?: string | null;
  collection?: string | null;
  material?: string | null;
  description?: string | null;
  supplierId?: number | null;
  costCents?: number | null;
  priceCents?: number | null;
  lowStockThreshold?: number | null;
  variants: VariantInput[];
};

export type Variant = {
  id: number;
  productId: number;
  position: number;
  color: string | null;
  size: string | null;
  sku: string | null;
  stock: number;
  archivedAt: string | null;
};

export type Photo = { id: number; productId: number; fileName: string; position: number };

export type Product = {
  id: number;
  category: ProductType;
  name: string;
  sku: string;
  collection: string | null;
  material: string | null;
  description: string | null;
  supplierId: number | null;
  supplierName: string | null;
  costCents: number | null;
  priceCents: number | null;
  lowStockThreshold: number;
  archivedAt: string | null;
  createdAt: string;
  variants: Variant[];
  photos: Photo[];
};

const MAX_STOCK = 100_000;
const SKU_RE = /^[A-Z0-9][A-Z0-9._-]{0,39}$/;

/** "Preto · 41", "Caramelo", "41" ou "Único". */
export function variantLabel(v: { color: string | null; size: string | null }): string {
  return [v.color, v.size].filter(Boolean).join(" · ") || "Único";
}

/** Lucro por peça, margem sobre o preço e markup (preço ÷ custo). */
export function marginInfo(costCents: number | null, priceCents: number | null) {
  if (costCents == null || priceCents == null || priceCents <= 0) return null;
  const profitCents = priceCents - costCents;
  return {
    profitCents,
    marginPct: (profitCents / priceCents) * 100,
    markup: costCents > 0 ? priceCents / costCents : null,
  };
}

function normalizeSku(v: unknown): string | null {
  const t = cleanText(v, 40);
  return t ? t.toUpperCase().replace(/\s+/g, "-") : null;
}

function stripAccents(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Próximo código livre da categoria: SAP-0001, SAP-0002… */
export function nextSku(db: DB, category: ProductType): string {
  const prefix = SKU_PREFIX[category];
  const rows = db.$client.prepare("SELECT sku FROM products WHERE sku LIKE ?").all(`${prefix}-%`) as { sku: string }[];
  let max = 0;
  for (const r of rows) {
    const m = new RegExp(`^${prefix}-(\\d+)$`, "i").exec(r.sku);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(4, "0")}`;
}

function skuTaken(db: DB, sku: string, exceptProductId?: number) {
  return Boolean(
    db.$client.prepare("SELECT 1 FROM products WHERE sku = ? COLLATE NOCASE AND id IS NOT ?").get(sku, exceptProductId ?? null),
  );
}

function variantSkuTaken(db: DB, sku: string, exceptVariantId?: number | null) {
  return Boolean(
    db.$client
      .prepare("SELECT 1 FROM product_variants WHERE sku = ? COLLATE NOCASE AND id IS NOT ?")
      .get(sku, exceptVariantId ?? null),
  );
}

/** Código da variação: SAP-0001-PRE-41. Evita repetição acrescentando -2, -3… */
function autoVariantSku(db: DB, productSku: string, v: { color: string | null; size: string | null }, reserved: Set<string>) {
  const color = v.color ? stripAccents(v.color).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3) : "";
  const size = v.size ? stripAccents(v.size).toUpperCase().replace(/[^A-Z0-9.]/g, "") : "";
  const base = [productSku, color, size].filter(Boolean).join("-");
  let sku = base;
  for (let n = 2; reserved.has(sku.toUpperCase()) || variantSkuTaken(db, sku); n++) sku = `${base}-${n}`;
  reserved.add(sku.toUpperCase());
  return sku;
}

function normalize(db: DB, input: ProductInput, currentId?: number) {
  const errors: Record<string, string> = {};
  const category = input.category as ProductType;
  if (!PRODUCT_TYPES.includes(category)) errors.category = "Escolha a categoria.";
  const name = cleanText(input.name, 120);
  if (!name) errors.name = "Informe o nome do produto.";

  let sku = normalizeSku(input.sku);
  if (sku) {
    if (!SKU_RE.test(sku)) errors.sku = "Use só letras, números, ponto, hífen ou sublinhado.";
    else if (skuTaken(db, sku, currentId)) errors.sku = "Já existe um produto com este código.";
  } else if (!errors.category) {
    sku = nextSku(db, category);
  }

  let supplierId: number | null = null;
  if (input.supplierId != null) {
    const ok = db.$client.prepare("SELECT 1 FROM suppliers WHERE id = ?").get(input.supplierId);
    if (ok) supplierId = input.supplierId;
    else errors.supplierId = "Fornecedor não encontrado.";
  }

  const money = (v: number | null | undefined, key: string, label: string) => {
    if (v == null) return null;
    if (!Number.isInteger(v) || v < 0) errors[key] = `${label} inválido.`;
    else if (v > MAX_AMOUNT_CENTS) errors[key] = `${label} acima do limite.`;
    return v;
  };
  const costCents = money(input.costCents, "cost", "Custo");
  const priceCents = money(input.priceCents, "price", "Preço");

  let lowStockThreshold = 1;
  if (input.lowStockThreshold != null) {
    if (!Number.isInteger(input.lowStockThreshold) || input.lowStockThreshold < 0 || input.lowStockThreshold > 9999)
      errors.lowStockThreshold = "Informe um número inteiro (0 desliga o aviso).";
    else lowStockThreshold = input.lowStockThreshold;
  }

  const ownIds = currentId
    ? new Set((db.$client.prepare("SELECT id FROM product_variants WHERE product_id = ?").all(currentId) as { id: number }[]).map((r) => r.id))
    : new Set<number>();
  const seen = new Map<string, number>();
  const seenSku = new Set<string>();
  const raw = input.variants.length ? input.variants : [{}];
  const variants = raw.map((v, i) => {
    const color = cleanText(v.color, 40);
    const size = cleanText(v.size, 20);
    const vsku = normalizeSku(v.sku);
    const id = v.id && ownIds.has(v.id) ? v.id : null;
    if (v.id && !id) errors[`variants.${i}`] = "Variação inválida. Recarregue a página.";
    const key = `${(color ?? "").toLowerCase()}|${(size ?? "").toLowerCase()}`;
    if (seen.has(key)) errors[`variants.${i}`] = `Variação repetida (igual à linha ${seen.get(key)! + 1}).`;
    else seen.set(key, i);
    if (vsku) {
      if (!SKU_RE.test(vsku)) errors[`variants.${i}.sku`] = "Código inválido.";
      else if (seenSku.has(vsku) || variantSkuTaken(db, vsku, id)) errors[`variants.${i}.sku`] = "Código já usado.";
      seenSku.add(vsku);
    }
    let initialStock = 0;
    if (!id && v.initialStock != null) {
      if (!Number.isInteger(v.initialStock) || v.initialStock < 0 || v.initialStock > MAX_STOCK)
        errors[`variants.${i}.stock`] = "Estoque deve ser um número inteiro (0 ou mais).";
      else initialStock = v.initialStock;
    }
    return { id, color, size, sku: vsku, initialStock, position: i + 1 };
  });

  if (Object.keys(errors).length) throw invalid(errors);
  return {
    category,
    name: name!,
    sku: sku!,
    collection: cleanText(input.collection, 80),
    material: cleanText(input.material, 120),
    description: cleanMultiline(input.description),
    supplierId,
    costCents,
    priceCents,
    lowStockThreshold,
    variants,
  };
}

type Normalized = ReturnType<typeof normalize>;

function insertVariants(db: DB, productId: number, productSku: string, variants: Normalized["variants"], today: string) {
  const ins = db.$client.prepare(
    "INSERT INTO product_variants (product_id, position, color, size, sku, stock) VALUES (?, ?, ?, ?, ?, 0)",
  );
  const mov = db.$client.prepare(
    "INSERT INTO stock_movements (variant_id, kind, quantity, date, note) VALUES (?, 'inicial', ?, ?, NULL)",
  );
  const reserved = new Set(variants.map((v) => v.sku?.toUpperCase()).filter(Boolean) as string[]);
  const created: number[] = [];
  for (const v of variants.filter((x) => !x.id)) {
    const sku = v.sku ?? autoVariantSku(db, productSku, v, reserved);
    const id = Number(ins.run(productId, v.position, v.color, v.size, sku).lastInsertRowid);
    if (v.initialStock > 0) mov.run(id, v.initialStock, today);
    created.push(id);
  }
  recomputeStock(db, created);
}

export function createProduct(db: DB, input: ProductInput, today: string): number {
  const p = normalize(db, input);
  return db.$client.transaction(() => {
    const r = db.$client
      .prepare(
        `INSERT INTO products (category, name, sku, collection, material, description, supplier_id, cost_cents, price_cents, low_stock_threshold)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(p.category, p.name, p.sku, p.collection, p.material, p.description, p.supplierId, p.costCents, p.priceCents, p.lowStockThreshold);
    const id = Number(r.lastInsertRowid);
    insertVariants(db, id, p.sku, p.variants, today);
    return id;
  })();
}

export function updateProduct(db: DB, id: number, input: ProductInput, today: string) {
  if (!db.$client.prepare("SELECT 1 FROM products WHERE id = ?").get(id)) throw new NotFoundError("Produto não encontrado.");
  const p = normalize(db, input, id);
  db.$client.transaction(() => {
    db.$client
      .prepare(
        `UPDATE products SET category = ?, name = ?, sku = ?, collection = ?, material = ?, description = ?, supplier_id = ?,
           cost_cents = ?, price_cents = ?, low_stock_threshold = ?, updated_at = ? WHERE id = ?`,
      )
      .run(p.category, p.name, p.sku, p.collection, p.material, p.description, p.supplierId, p.costCents, p.priceCents, p.lowStockThreshold, nowISO(), id);

    // Variações que saíram da lista: apaga se nunca foram usadas; senão, arquiva (mantém o histórico).
    const keep = new Set(p.variants.filter((v) => v.id).map((v) => v.id!));
    const existing = db.$client.prepare("SELECT id FROM product_variants WHERE product_id = ?").all(id) as { id: number }[];
    for (const { id: vid } of existing) {
      if (keep.has(vid)) continue;
      const used =
        db.$client.prepare("SELECT 1 FROM customer_order_items WHERE variant_id = ?").get(vid) ||
        db.$client.prepare("SELECT 1 FROM stock_movements WHERE variant_id = ? AND kind <> 'inicial'").get(vid);
      if (used) db.$client.prepare("UPDATE product_variants SET archived_at = COALESCE(archived_at, ?) WHERE id = ?").run(nowISO(), vid);
      else db.$client.prepare("DELETE FROM product_variants WHERE id = ?").run(vid);
    }
    const reserved = new Set(p.variants.map((v) => v.sku?.toUpperCase()).filter(Boolean) as string[]);
    const upd = db.$client.prepare(
      "UPDATE product_variants SET position = ?, color = ?, size = ?, sku = ?, archived_at = NULL WHERE id = ?",
    );
    for (const v of p.variants.filter((x) => x.id)) {
      upd.run(v.position, v.color, v.size, v.sku ?? autoVariantSku(db, p.sku, v, reserved), v.id);
    }
    insertVariants(db, id, p.sku, p.variants, today);
  })();
}

export function setProductArchived(db: DB, id: number, archived: boolean) {
  const r = db.$client
    .prepare("UPDATE products SET archived_at = ?, updated_at = ? WHERE id = ?")
    .run(archived ? nowISO() : null, nowISO(), id);
  if (!r.changes) throw new NotFoundError("Produto não encontrado.");
}

/** Exclui de vez só produtos que nunca apareceram em pedidos. Devolve os arquivos de foto para apagar. */
export function deleteProduct(db: DB, id: number): string[] {
  if (db.$client.prepare("SELECT 1 FROM customer_order_items WHERE product_id = ?").get(id))
    throw new DomainError("Este produto já aparece em pedidos de clientes. Use “Desativar” para tirá-lo do catálogo.");
  const files = (db.$client.prepare("SELECT file_name AS f FROM product_photos WHERE product_id = ?").all(id) as { f: string }[]).map((r) => r.f);
  const r = db.$client.prepare("DELETE FROM products WHERE id = ?").run(id);
  if (!r.changes) throw new NotFoundError("Produto não encontrado.");
  return files;
}

const PRODUCT_SELECT = `SELECT p.id, p.category, p.name, p.sku, p.collection, p.material, p.description,
  p.supplier_id AS supplierId, s.name AS supplierName, p.cost_cents AS costCents, p.price_cents AS priceCents,
  p.low_stock_threshold AS lowStockThreshold, p.archived_at AS archivedAt, p.created_at AS createdAt
  FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id`;

const VARIANT_SELECT = `SELECT id, product_id AS productId, position, color, size, sku, stock, archived_at AS archivedAt
  FROM product_variants`;

export function getProduct(db: DB, id: number, opts: { includeArchivedVariants?: boolean } = {}): Product | undefined {
  const p = db.$client.prepare(`${PRODUCT_SELECT} WHERE p.id = ?`).get(id) as Omit<Product, "variants" | "photos"> | undefined;
  if (!p) return undefined;
  const variants = db.$client
    .prepare(`${VARIANT_SELECT} WHERE product_id = ? ${opts.includeArchivedVariants ? "" : "AND archived_at IS NULL"} ORDER BY archived_at IS NOT NULL, position, id`)
    .all(id) as Variant[];
  const photos = db.$client
    .prepare("SELECT id, product_id AS productId, file_name AS fileName, position FROM product_photos WHERE product_id = ? ORDER BY position, id")
    .all(id) as Photo[];
  return { ...p, variants, photos };
}

export type ProductListRow = {
  id: number;
  category: ProductType;
  name: string;
  sku: string;
  collection: string | null;
  costCents: number | null;
  priceCents: number | null;
  lowStockThreshold: number;
  archivedAt: string | null;
  coverPhotoId: number | null;
  variantCount: number;
  totalStock: number;
  lowVariants: number;
  soldQty: number;
  wishedQty: number;
  colors: string | null;
  sizes: string | null;
};

export type ProductFilter = {
  q?: string | null;
  category?: ProductType | null;
  status?: "ativos" | "inativos" | "todos";
  lowStock?: boolean;
};

export function listProducts(db: DB, f: ProductFilter = {}): ProductListRow[] {
  const where: string[] = [];
  const args: unknown[] = [];
  const status = f.status ?? "ativos";
  if (status === "ativos") where.push("p.archived_at IS NULL");
  if (status === "inativos") where.push("p.archived_at IS NOT NULL");
  if (f.category) {
    where.push("p.category = ?");
    args.push(f.category);
  }
  if (f.q) {
    const like = `%${f.q.replace(/[\\%_]/g, (ch) => "\\" + ch)}%`;
    where.push(`(p.name LIKE ? ESCAPE '\\' OR p.sku LIKE ? ESCAPE '\\' OR p.collection LIKE ? ESCAPE '\\' OR p.material LIKE ? ESCAPE '\\'
      OR EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND (v.color LIKE ? ESCAPE '\\' OR v.sku LIKE ? ESCAPE '\\')))`);
    args.push(like, like, like, like, like, like);
  }
  const rows = db.$client
    .prepare(
      `SELECT p.id, p.category, p.name, p.sku, p.collection, p.cost_cents AS costCents, p.price_cents AS priceCents,
         p.low_stock_threshold AS lowStockThreshold, p.archived_at AS archivedAt,
         (SELECT id FROM product_photos ph WHERE ph.product_id = p.id ORDER BY position, id LIMIT 1) AS coverPhotoId,
         (SELECT COUNT(*) FROM product_variants v WHERE v.product_id = p.id AND v.archived_at IS NULL) AS variantCount,
         (SELECT COALESCE(SUM(stock), 0) FROM product_variants v WHERE v.product_id = p.id AND v.archived_at IS NULL) AS totalStock,
         (SELECT COUNT(*) FROM product_variants v WHERE v.product_id = p.id AND v.archived_at IS NULL
            AND v.stock <= p.low_stock_threshold) AS lowVariants,
         (SELECT COALESCE(SUM(i.quantity), 0) FROM customer_order_items i JOIN customer_orders o ON o.id = i.order_id
            WHERE i.product_id = p.id AND o.status IN ('entregue', 'em_andamento')) AS soldQty,
         (SELECT COALESCE(SUM(i.quantity), 0) FROM customer_order_items i JOIN customer_orders o ON o.id = i.order_id
            WHERE i.product_id = p.id AND o.status = 'desejado') AS wishedQty,
         (SELECT GROUP_CONCAT(color, ', ') FROM (SELECT DISTINCT color FROM product_variants v
            WHERE v.product_id = p.id AND v.archived_at IS NULL AND color IS NOT NULL ORDER BY position)) AS colors,
         (SELECT GROUP_CONCAT(size, ', ') FROM (SELECT DISTINCT size FROM product_variants v
            WHERE v.product_id = p.id AND v.archived_at IS NULL AND size IS NOT NULL ORDER BY position)) AS sizes
       FROM products p
       ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY p.archived_at IS NOT NULL, p.category, p.name COLLATE NOCASE`,
    )
    .all(...args) as ProductListRow[];
  return f.lowStock ? rows.filter((r) => r.lowStockThreshold > 0 && r.lowVariants > 0) : rows;
}

/** Números do catálogo: só produtos ativos e variações ativas. */
export function catalogOverview(db: DB) {
  return db.$client
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM products WHERE archived_at IS NULL) AS products,
         COALESCE(SUM(CASE WHEN v.stock > 0 THEN v.stock END), 0) AS pieces,
         COALESCE(SUM(CASE WHEN v.stock > 0 THEN v.stock * p.cost_cents END), 0) AS stockCostCents,
         COALESCE(SUM(CASE WHEN v.stock > 0 THEN v.stock * p.price_cents END), 0) AS stockPriceCents,
         COALESCE(SUM(CASE WHEN p.low_stock_threshold > 0 AND v.stock > 0 AND v.stock <= p.low_stock_threshold THEN 1 END), 0) AS lowVariants,
         COALESCE(SUM(CASE WHEN v.stock <= 0 THEN 1 END), 0) AS outVariants
       FROM product_variants v JOIN products p ON p.id = v.product_id
       WHERE p.archived_at IS NULL AND v.archived_at IS NULL`,
    )
    .get() as { products: number; pieces: number; stockCostCents: number; stockPriceCents: number; lowVariants: number; outVariants: number };
}

export type CatalogOption = {
  variantId: number;
  productId: number;
  productName: string;
  category: ProductType;
  label: string;
  sku: string | null;
  priceCents: number | null;
  stock: number;
};

/** Variações ativas para escolher num pedido. Inclui as variações já usadas no pedido em edição. */
export function catalogOptions(db: DB, includeVariantIds: number[] = []): CatalogOption[] {
  const extra = includeVariantIds.filter((n) => Number.isInteger(n));
  const rows = db.$client
    .prepare(
      `SELECT v.id AS variantId, p.id AS productId, p.name AS productName, p.category, v.color, v.size, v.sku,
         p.price_cents AS priceCents, v.stock
       FROM product_variants v JOIN products p ON p.id = v.product_id
       WHERE (p.archived_at IS NULL AND v.archived_at IS NULL)
         ${extra.length ? `OR v.id IN (${extra.map(() => "?").join(",")})` : ""}
       ORDER BY p.category, p.name COLLATE NOCASE, v.position`,
    )
    .all(...extra) as (Omit<CatalogOption, "label"> & { color: string | null; size: string | null })[];
  return rows.map(({ color, size, ...r }) => ({ ...r, label: variantLabel({ color, size }) }));
}

export type ProductOrderLine = {
  orderId: number;
  orderDate: string;
  status: "entregue" | "em_andamento" | "desejado";
  customerId: number;
  customerName: string;
  variantId: number | null;
  color: string | null;
  size: string | null;
  quantity: number;
  unitPriceCents: number | null;
  totalCents: number;
};

/** Pedidos de clientes ligados ao produto (vendas e desejos). */
export function productOrders(db: DB, productId: number): ProductOrderLine[] {
  return db.$client
    .prepare(
      `SELECT o.id AS orderId, o.order_date AS orderDate, o.status, c.id AS customerId, c.name AS customerName,
         i.variant_id AS variantId, v.color, v.size, i.quantity, i.unit_price_cents AS unitPriceCents, i.total_cents AS totalCents
       FROM customer_order_items i
       JOIN customer_orders o ON o.id = i.order_id
       JOIN customers c ON c.id = o.customer_id
       LEFT JOIN product_variants v ON v.id = i.variant_id
       WHERE i.product_id = ?
       ORDER BY o.order_date DESC, o.id DESC`,
    )
    .all(productId) as ProductOrderLine[];
}
