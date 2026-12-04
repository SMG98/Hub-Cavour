import type { DB } from "@/db/client";
import { MOVEMENT_KINDS, type MovementKind } from "@/db/schema";
import { isValidISODate, isValidMonth } from "@/lib/dates";
import { DomainError, invalid, NotFoundError, cleanText, nowISO } from "@/lib/errors";
import { assertExpenseType, resolveCategory } from "./categories";

export const MAX_AMOUNT_CENTS = 100_000_000_00; // R$ 100 milhões: limite de sanidade

export type MovementInput = {
  kind: MovementKind;
  date: string;
  amountCents: number | null;
  description: string | null;
  expenseTypeId?: string | null;
  categoryId?: number | string | null;
  newCategoryName?: string | null;
  referenceMonth?: string | null;
  idempotencyKey?: string | null;
};

export type MovementRow = {
  id: number;
  kind: MovementKind;
  date: string;
  amountCents: number;
  description: string;
  expenseTypeId: string | null;
  expenseTypeLabel: string | null;
  categoryId: number | null;
  categoryName: string | null;
  categoryArchived: number;
  referenceMonth: string | null;
  supplierId: number | null;
  supplierName: string | null;
  supplierPaymentId: number | null;
  payableId: number | null;
  createdAt: string;
  updatedAt: string;
};

export function validateAmount(amountCents: number | null, field = "amount"): number {
  if (amountCents == null || !Number.isInteger(amountCents) || amountCents <= 0) {
    throw new DomainError("Informe um valor maior que zero.", { [field]: "Informe um valor maior que zero." });
  }
  if (amountCents > MAX_AMOUNT_CENTS) {
    throw new DomainError("Valor acima do limite permitido.", { [field]: "Valor acima do limite permitido." });
  }
  return amountCents;
}

export function validateDate(date: unknown, field = "date", label = "a data"): string {
  if (!isValidISODate(date)) {
    throw new DomainError(`Informe ${label} no formato DD/MM/AAAA.`, { [field]: `Informe ${label}.` });
  }
  return date;
}

type Normalized = {
  kind: MovementKind;
  date: string;
  amountCents: number;
  description: string;
  expenseTypeId: string | null;
  categoryId: number | null;
  referenceMonth: string | null;
};

function normalize(db: DB, input: MovementInput, keepCategoryId: number | null): Normalized {
  if (!MOVEMENT_KINDS.includes(input.kind)) throw new DomainError("Tipo de lançamento inválido.");
  const errors: Record<string, string> = {};
  const collect = <T,>(fn: () => T): T | undefined => {
    try {
      return fn();
    } catch (e) {
      if (e instanceof DomainError) Object.assign(errors, e.fieldErrors);
      else throw e;
      return undefined;
    }
  };
  const date = collect(() => validateDate(input.date, "date", "a data"));
  const amountCents = collect(() => validateAmount(input.amountCents));
  const description = cleanText(input.description, 200);
  if (!description) {
    errors.description =
      input.kind === "pro_labore" ? "Informe a descrição ou quem recebeu." : "Informe a descrição.";
  }
  let expenseTypeId: string | null = null;
  let categoryId: number | null = null;
  if (input.kind === "despesa") {
    expenseTypeId = collect(() => assertExpenseType(db, input.expenseTypeId)) ?? null;
    if (!errors.expenseTypeId) {
      // só cria categoria nova se o restante estiver válido
      if (Object.keys(errors).length === 0) {
        categoryId =
          collect(() =>
            resolveCategory(db, {
              categoryId: input.categoryId,
              newCategoryName: input.newCategoryName,
              keepId: keepCategoryId,
            }),
          ) ?? null;
      } else if (!input.categoryId && !cleanText(input.newCategoryName)) {
        errors.categoryId = "Escolha a categoria.";
      }
    }
  }
  let referenceMonth: string | null = null;
  if (input.kind === "pro_labore" && input.referenceMonth) {
    if (!isValidMonth(input.referenceMonth)) errors.referenceMonth = "Mês de referência inválido.";
    else referenceMonth = input.referenceMonth;
  }
  if (Object.keys(errors).length) throw invalid(errors);
  return {
    kind: input.kind,
    date: date!,
    amountCents: amountCents!,
    description: description!,
    expenseTypeId,
    categoryId,
    referenceMonth,
  };
}

/** Cria um lançamento manual. Reenvio com a mesma chave devolve o lançamento original. */
export function createMovement(db: DB, input: MovementInput): { id: number; duplicate: boolean } {
  return db.transaction(
    () => {
      if (input.idempotencyKey) {
        const existing = db.$client
          .prepare("SELECT id FROM cash_movements WHERE idempotency_key = ?")
          .get(input.idempotencyKey) as { id: number } | undefined;
        if (existing) return { id: existing.id, duplicate: true };
      }
      const n = normalize(db, input, null);
      const r = db.$client
        .prepare(
          `INSERT INTO cash_movements (kind, date, amount_cents, description, expense_type_id, category_id, reference_month, idempotency_key)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(n.kind, n.date, n.amountCents, n.description, n.expenseTypeId, n.categoryId, n.referenceMonth, input.idempotencyKey ?? null);
      return { id: Number(r.lastInsertRowid), duplicate: false };
    },
    { behavior: "immediate" },
  );
}

function getRaw(db: DB, id: number) {
  return db.$client
    .prepare("SELECT id, kind, category_id AS categoryId, supplier_payment_id AS supplierPaymentId, voided_at AS voidedAt FROM cash_movements WHERE id = ?")
    .get(id) as
    | { id: number; kind: MovementKind; categoryId: number | null; supplierPaymentId: number | null; voidedAt: string | null }
    | undefined;
}

function assertManual(row: ReturnType<typeof getRaw>) {
  if (!row || row.voidedAt) throw new NotFoundError("Lançamento não encontrado.");
  if (row.supplierPaymentId) {
    throw new DomainError(
      "Este lançamento foi gerado por um pagamento a fornecedor. Corrija-o pelo pagamento em Contas a pagar.",
    );
  }
}

/** Corrige um lançamento manual (o tipo de lançamento não muda). */
export function updateMovement(db: DB, id: number, input: Omit<MovementInput, "kind" | "idempotencyKey">) {
  db.transaction(
    () => {
      const row = getRaw(db, id);
      assertManual(row);
      const n = normalize(db, { ...input, kind: row!.kind }, row!.categoryId);
      db.$client
        .prepare(
          `UPDATE cash_movements SET date = ?, amount_cents = ?, description = ?, expense_type_id = ?, category_id = ?,
             reference_month = ?, updated_at = ? WHERE id = ?`,
        )
        .run(n.date, n.amountCents, n.description, n.expenseTypeId, n.categoryId, n.referenceMonth, nowISO(), id);
    },
    { behavior: "immediate" },
  );
}

/** Exclui (anula) um lançamento manual. Fica fora de todos os saldos e listas. */
export function voidMovement(db: DB, id: number) {
  db.transaction(
    () => {
      const row = getRaw(db, id);
      assertManual(row);
      db.$client.prepare("UPDATE cash_movements SET voided_at = ?, updated_at = ? WHERE id = ?").run(nowISO(), nowISO(), id);
    },
    { behavior: "immediate" },
  );
}

const SELECT_MOVEMENT = `
  SELECT m.id, m.kind, m.date, m.amount_cents AS amountCents, m.description,
    m.expense_type_id AS expenseTypeId, et.label AS expenseTypeLabel,
    m.category_id AS categoryId, c.name AS categoryName, (c.archived_at IS NOT NULL) AS categoryArchived,
    m.reference_month AS referenceMonth,
    m.supplier_id AS supplierId, s.name AS supplierName,
    m.supplier_payment_id AS supplierPaymentId, sp.payable_id AS payableId,
    m.created_at AS createdAt, m.updated_at AS updatedAt
  FROM cash_movements m
  LEFT JOIN expense_types et ON et.id = m.expense_type_id
  LEFT JOIN categories c ON c.id = m.category_id
  LEFT JOIN suppliers s ON s.id = m.supplier_id
  LEFT JOIN supplier_payments sp ON sp.id = m.supplier_payment_id`;

export function getMovement(db: DB, id: number): MovementRow | undefined {
  return db.$client.prepare(`${SELECT_MOVEMENT} WHERE m.id = ? AND m.voided_at IS NULL`).get(id) as
    | MovementRow
    | undefined;
}

export type MovementFilters = {
  start: string;
  end: string;
  q?: string | null;
  direction?: "entrada" | "saida" | null;
  kind?: MovementKind | null;
  expenseTypeId?: string | null;
  categoryId?: number | null;
  supplierId?: number | null;
};

export function listMovements(db: DB, f: MovementFilters): MovementRow[] {
  const where = ["m.voided_at IS NULL", "m.date >= ?", "m.date <= ?"];
  const args: unknown[] = [f.start, f.end];
  if (f.q) {
    where.push("(m.description LIKE ? ESCAPE '\\' OR s.name LIKE ? ESCAPE '\\')");
    const like = `%${f.q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    args.push(like, like);
  }
  if (f.direction === "entrada") where.push("m.kind = 'entrada'");
  if (f.direction === "saida") where.push("m.kind <> 'entrada'");
  if (f.kind) {
    where.push("m.kind = ?");
    args.push(f.kind);
  }
  if (f.expenseTypeId) {
    where.push("m.expense_type_id = ?");
    args.push(f.expenseTypeId);
  }
  if (f.categoryId) {
    where.push("m.category_id = ?");
    args.push(f.categoryId);
  }
  if (f.supplierId) {
    where.push("m.supplier_id = ?");
    args.push(f.supplierId);
  }
  return db.$client
    .prepare(`${SELECT_MOVEMENT} WHERE ${where.join(" AND ")} ORDER BY m.date DESC, m.id DESC`)
    .all(...args) as MovementRow[];
}
