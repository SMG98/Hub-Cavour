import type { DB } from "@/db/client";
import { invalid, NotFoundError, cleanMultiline, cleanText, nowISO } from "@/lib/errors";

export type Supplier = {
  id: number;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
};

export type SupplierInput = {
  name: unknown;
  contactName?: unknown;
  phone?: unknown;
  email?: unknown;
  notes?: unknown;
};

const SELECT = `SELECT id, name, contact_name AS contactName, phone, email, notes,
  archived_at AS archivedAt, created_at AS createdAt FROM suppliers`;

function normalize(input: SupplierInput) {
  const errors: Record<string, string> = {};
  const name = cleanText(input.name, 120);
  if (!name) errors.name = "Informe o nome do fornecedor.";
  const email = cleanText(input.email, 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "E-mail inválido.";
  const phone = cleanText(input.phone, 40);
  if (phone && !/^[\d\s()+\-.]{8,}$/.test(phone)) errors.phone = "Telefone inválido.";
  if (Object.keys(errors).length) throw invalid(errors);
  return {
    name: name!,
    contactName: cleanText(input.contactName, 120),
    phone,
    email,
    notes: cleanMultiline(input.notes),
  };
}

export function createSupplier(db: DB, input: SupplierInput): number {
  const s = normalize(input);
  const r = db.$client
    .prepare("INSERT INTO suppliers (name, contact_name, phone, email, notes) VALUES (?, ?, ?, ?, ?)")
    .run(s.name, s.contactName, s.phone, s.email, s.notes);
  return Number(r.lastInsertRowid);
}

export function updateSupplier(db: DB, id: number, input: SupplierInput) {
  const s = normalize(input);
  const r = db.$client
    .prepare(
      "UPDATE suppliers SET name = ?, contact_name = ?, phone = ?, email = ?, notes = ?, updated_at = ? WHERE id = ?",
    )
    .run(s.name, s.contactName, s.phone, s.email, s.notes, nowISO(), id);
  if (!r.changes) throw new NotFoundError("Fornecedor não encontrado.");
}

export function setSupplierArchived(db: DB, id: number, archived: boolean) {
  const r = db.$client
    .prepare("UPDATE suppliers SET archived_at = ?, updated_at = ? WHERE id = ?")
    .run(archived ? nowISO() : null, nowISO(), id);
  if (!r.changes) throw new NotFoundError("Fornecedor não encontrado.");
}

export function getSupplier(db: DB, id: number): Supplier | undefined {
  return db.$client.prepare(`${SELECT} WHERE id = ?`).get(id) as Supplier | undefined;
}

export function listActiveSuppliers(db: DB): Pick<Supplier, "id" | "name">[] {
  return db.$client
    .prepare("SELECT id, name FROM suppliers WHERE archived_at IS NULL ORDER BY name COLLATE NOCASE")
    .all() as Pick<Supplier, "id" | "name">[];
}

export function listAllSuppliersForFilter(db: DB) {
  return db.$client
    .prepare("SELECT id, name, archived_at AS archivedAt FROM suppliers ORDER BY archived_at IS NOT NULL, name COLLATE NOCASE")
    .all() as Pick<Supplier, "id" | "name" | "archivedAt">[];
}

export type SupplierListRow = Supplier & {
  outstandingCents: number;
  overdueCents: number;
  nextDueDate: string | null;
  openOrders: number;
};

/** Diretório com saldos em aberto, calculados a partir das parcelas e pagamentos ativos. */
export function listSuppliers(
  db: DB,
  opts: { q?: string | null; includeArchived?: boolean },
  today: string,
): SupplierListRow[] {
  const where: string[] = [];
  const args: unknown[] = [today, today];
  if (!opts.includeArchived) where.push("s.archived_at IS NULL");
  if (opts.q) {
    const like = `%${opts.q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    where.push(
      "(s.name LIKE ? ESCAPE '\\' OR s.contact_name LIKE ? ESCAPE '\\' OR s.phone LIKE ? ESCAPE '\\' OR s.email LIKE ? ESCAPE '\\')",
    );
    args.push(like, like, like, like);
  }
  return db.$client
    .prepare(
      `WITH inst AS (
         SELECT i.id, i.due_date, p.supplier_id,
           i.amount_cents - COALESCE((SELECT SUM(sp.amount_cents) FROM supplier_payments sp
              WHERE sp.installment_id = i.id AND sp.voided_at IS NULL), 0) AS open_cents,
           i.payable_id
         FROM installments i JOIN payables p ON p.id = i.payable_id
       )
       SELECT s.id, s.name, s.contact_name AS contactName, s.phone, s.email, s.notes,
         s.archived_at AS archivedAt, s.created_at AS createdAt,
         COALESCE((SELECT SUM(open_cents) FROM inst WHERE inst.supplier_id = s.id AND open_cents > 0), 0) AS outstandingCents,
         COALESCE((SELECT SUM(open_cents) FROM inst WHERE inst.supplier_id = s.id AND open_cents > 0 AND due_date < ?), 0) AS overdueCents,
         (SELECT MIN(due_date) FROM inst WHERE inst.supplier_id = s.id AND open_cents > 0 AND due_date >= ?) AS nextDueDate,
         (SELECT COUNT(DISTINCT payable_id) FROM inst WHERE inst.supplier_id = s.id AND open_cents > 0) AS openOrders
       FROM suppliers s
       ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY s.archived_at IS NOT NULL, s.name COLLATE NOCASE`,
    )
    .all(...args) as SupplierListRow[];
}
