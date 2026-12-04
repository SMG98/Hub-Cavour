import type { DB } from "@/db/client";
import { DomainError, NotFoundError, cleanText, nowISO } from "@/lib/errors";

export type Category = { id: number; name: string; archivedAt: string | null };
export type ExpenseType = { id: string; label: string };

export function listExpenseTypes(db: DB): ExpenseType[] {
  return db.$client
    .prepare("SELECT id, label FROM expense_types ORDER BY sort_order, label")
    .all() as ExpenseType[];
}

export function assertExpenseType(db: DB, id: unknown): string {
  if (typeof id !== "string" || !db.$client.prepare("SELECT 1 FROM expense_types WHERE id = ?").get(id)) {
    throw new DomainError("Escolha o tipo de despesa.", { expenseTypeId: "Escolha o tipo de despesa." });
  }
  return id;
}

export function listCategories(db: DB, opts: { includeArchived?: boolean } = {}): Category[] {
  const where = opts.includeArchived ? "" : "WHERE archived_at IS NULL";
  return db.$client
    .prepare(
      `SELECT id, name, archived_at AS archivedAt FROM categories ${where}
       ORDER BY archived_at IS NOT NULL, name COLLATE NOCASE`,
    )
    .all() as Category[];
}

export function listCategoriesWithUsage(db: DB) {
  return db.$client
    .prepare(
      `SELECT c.id, c.name, c.archived_at AS archivedAt,
         (SELECT count(*) FROM cash_movements m WHERE m.category_id = c.id AND m.voided_at IS NULL) AS usage
       FROM categories c
       ORDER BY c.archived_at IS NOT NULL, c.name COLLATE NOCASE`,
    )
    .all() as (Category & { usage: number })[];
}

export function getCategory(db: DB, id: number): Category | undefined {
  return db.$client
    .prepare("SELECT id, name, archived_at AS archivedAt FROM categories WHERE id = ?")
    .get(id) as Category | undefined;
}

function validName(raw: unknown): string {
  const name = cleanText(raw, 60);
  if (!name) throw new DomainError("Informe o nome da categoria.", { name: "Informe o nome da categoria." });
  return name;
}

function findByName(db: DB, name: string) {
  return db.$client
    .prepare("SELECT id, name, archived_at AS archivedAt FROM categories WHERE name = ? COLLATE NOCASE")
    .get(name) as Category | undefined;
}

export function createCategory(db: DB, rawName: unknown): Category {
  const name = validName(rawName);
  const existing = findByName(db, name);
  if (existing) {
    const msg = existing.archivedAt
      ? `Já existe a categoria arquivada “${existing.name}”. Reative-a em Categorias.`
      : `Já existe a categoria “${existing.name}”.`;
    throw new DomainError(msg, { name: msg });
  }
  const r = db.$client.prepare("INSERT INTO categories (name) VALUES (?)").run(name);
  return { id: Number(r.lastInsertRowid), name, archivedAt: null };
}

export function renameCategory(db: DB, id: number, rawName: unknown) {
  const name = validName(rawName);
  if (!getCategory(db, id)) throw new NotFoundError("Categoria não encontrada.");
  const other = findByName(db, name);
  if (other && other.id !== id) {
    throw new DomainError(`Já existe a categoria “${other.name}”.`, { name: `Já existe a categoria “${other.name}”.` });
  }
  db.$client.prepare("UPDATE categories SET name = ?, updated_at = ? WHERE id = ?").run(name, nowISO(), id);
}

export function setCategoryArchived(db: DB, id: number, archived: boolean) {
  if (!getCategory(db, id)) throw new NotFoundError("Categoria não encontrada.");
  db.$client
    .prepare("UPDATE categories SET archived_at = ?, updated_at = ? WHERE id = ?")
    .run(archived ? nowISO() : null, nowISO(), id);
}

/**
 * Categoria para classificar uma despesa/pagamento.
 * - `newCategoryName` preenchido: cria a categoria na hora (ou reaproveita uma ativa com o mesmo nome).
 * - Caso contrário exige uma categoria ativa; `keepId` permite manter a categoria
 *   (mesmo arquivada) que o lançamento já tinha ao corrigir um registro antigo.
 */
export function resolveCategory(
  db: DB,
  input: { categoryId?: unknown; newCategoryName?: unknown; keepId?: number | null },
): number {
  const newName = cleanText(input.newCategoryName, 60);
  if (newName) {
    const existing = findByName(db, newName);
    if (existing && !existing.archivedAt) return existing.id;
    return createCategory(db, newName).id;
  }
  const id = Number(input.categoryId);
  const cat = Number.isInteger(id) && id > 0 ? getCategory(db, id) : undefined;
  if (!cat) throw new DomainError("Escolha a categoria.", { categoryId: "Escolha a categoria." });
  if (cat.archivedAt && cat.id !== input.keepId) {
    throw new DomainError("Esta categoria está arquivada. Escolha uma categoria ativa.", {
      categoryId: "Categoria arquivada.",
    });
  }
  return cat.id;
}
