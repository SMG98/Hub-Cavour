import type Database from "better-sqlite3";

export const SEED_EXPENSE_TYPES = [
  { id: "fixo", label: "Custo fixo", sortOrder: 1 },
  { id: "variavel", label: "Custo variável", sortOrder: 2 },
] as const;

export const SEED_CATEGORIES = [
  { seedKey: "essencia", name: "Essência" },
  { seedKey: "formas", name: "Formas" },
  { seedKey: "calcanheiras", name: "Calcanheiras" },
  { seedKey: "caixas-individuais", name: "Caixas individuais" },
  { seedKey: "caixa-coletiva", name: "Caixa coletiva" },
  { seedKey: "carimbo", name: "Carimbo" },
  { seedKey: "palmilha", name: "Palmilha" },
] as const;

/**
 * Dados de referência. Idempotente: pode rodar a cada inicialização.
 * Categorias são identificadas por `seed_key`, então renomear ou arquivar
 * uma categoria semeada não a recria. Se já existir uma categoria criada
 * manualmente com o mesmo nome, ela é adotada em vez de duplicada.
 */
export function seedReferenceData(sqlite: Database.Database) {
  const insertType = sqlite.prepare(
    "INSERT OR IGNORE INTO expense_types (id, label, sort_order) VALUES (?, ?, ?)",
  );
  const adopt = sqlite.prepare(
    "UPDATE categories SET seed_key = ? WHERE seed_key IS NULL AND name = ? COLLATE NOCASE",
  );
  const exists = sqlite.prepare("SELECT 1 FROM categories WHERE seed_key = ?");
  const insertCategory = sqlite.prepare(
    "INSERT OR IGNORE INTO categories (name, seed_key) VALUES (?, ?)",
  );
  sqlite.transaction(() => {
    for (const t of SEED_EXPENSE_TYPES) insertType.run(t.id, t.label, t.sortOrder);
    for (const c of SEED_CATEGORIES) {
      if (exists.get(c.seedKey)) continue;
      adopt.run(c.seedKey, c.name);
      if (!exists.get(c.seedKey)) insertCategory.run(c.name, c.seedKey);
    }
  })();
}
