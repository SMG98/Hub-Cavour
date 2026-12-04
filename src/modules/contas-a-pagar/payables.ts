import type { DB } from "@/db/client";
import { PAYMENT_METHODS, type PaymentMethod } from "@/db/schema";
import { isValidISODate } from "@/lib/dates";
import { DomainError, invalid, NotFoundError, cleanMultiline, cleanText, nowISO } from "@/lib/errors";
import type { InstallmentStatus } from "@/lib/labels";
import { lineTotalCents } from "@/lib/money";
import { assertExpenseType, getCategory } from "@/modules/financeiro/categories";
import { MAX_AMOUNT_CENTS } from "@/modules/financeiro/ledger";

export type PayableInput = {
  supplierId: number | null;
  orderDate: string;
  paymentMethod: string;
  reference?: string | null;
  notes?: string | null;
  defaultExpenseTypeId?: string | null;
  defaultCategoryId?: number | null;
  items: { description: string; quantityMilli: number | null; unitPriceCents: number | null }[];
  /** `id` presente = parcela existente (edição). */
  installments: { id?: number | null; dueDate: string; amountCents: number | null }[];
  idempotencyKey?: string | null;
};

// ---------------------------------------------------------------------------
// Status derivado

export function deriveStatus(amountCents: number, paidCents: number): InstallmentStatus {
  if (paidCents <= 0) return "a_pagar";
  if (paidCents < amountCents) return "parcial";
  return "pago";
}

/** Parcela vencida: data de vencimento anterior a hoje e saldo em aberto. */
export function isOverdue(dueDate: string, outstandingCents: number, today: string) {
  return outstandingCents > 0 && dueDate < today;
}

// ---------------------------------------------------------------------------
// Validação

type NormalizedPayable = {
  supplierId: number;
  orderDate: string;
  paymentMethod: PaymentMethod;
  reference: string | null;
  notes: string | null;
  defaultExpenseTypeId: string | null;
  defaultCategoryId: number | null;
  items: { description: string; quantityMilli: number; unitPriceCents: number; totalCents: number }[];
  installments: { id: number | null; dueDate: string; amountCents: number }[];
  totalCents: number;
};

function normalizePayable(
  db: DB,
  input: PayableInput,
  current?: { supplierId: number; defaultCategoryId: number | null },
): NormalizedPayable {
  const errors: Record<string, string> = {};

  const supplierId = Number(input.supplierId);
  const supplier =
    Number.isInteger(supplierId) && supplierId > 0
      ? (db.$client.prepare("SELECT id, archived_at AS archivedAt FROM suppliers WHERE id = ?").get(supplierId) as
          | { id: number; archivedAt: string | null }
          | undefined)
      : undefined;
  if (!supplier) errors.supplierId = "Escolha o fornecedor.";
  else if (supplier.archivedAt && current?.supplierId !== supplier.id)
    errors.supplierId = "Este fornecedor está arquivado.";

  if (!isValidISODate(input.orderDate)) errors.orderDate = "Informe a data do pedido.";
  if (!PAYMENT_METHODS.includes(input.paymentMethod as PaymentMethod))
    errors.paymentMethod = "Escolha a forma de pagamento combinada.";

  let defaultExpenseTypeId: string | null = null;
  if (input.defaultExpenseTypeId) {
    try {
      defaultExpenseTypeId = assertExpenseType(db, input.defaultExpenseTypeId);
    } catch {
      errors.defaultExpenseTypeId = "Tipo de despesa inválido.";
    }
  }
  let defaultCategoryId: number | null = null;
  if (input.defaultCategoryId) {
    const cat = getCategory(db, Number(input.defaultCategoryId));
    if (!cat) errors.defaultCategoryId = "Categoria inválida.";
    else if (cat.archivedAt && current?.defaultCategoryId !== cat.id)
      errors.defaultCategoryId = "Esta categoria está arquivada.";
    else defaultCategoryId = cat.id;
  }

  const items: NormalizedPayable["items"] = [];
  if (!input.items.length) errors.items = "Adicione pelo menos um item.";
  input.items.forEach((it, i) => {
    const description = cleanText(it.description, 200);
    if (!description) errors[`items.${i}.description`] = "Informe a descrição.";
    if (!it.quantityMilli || !Number.isInteger(it.quantityMilli) || it.quantityMilli <= 0)
      errors[`items.${i}.quantity`] = "Quantidade deve ser maior que zero.";
    if (!it.unitPriceCents || !Number.isInteger(it.unitPriceCents) || it.unitPriceCents <= 0)
      errors[`items.${i}.unitPrice`] = "Preço deve ser maior que zero.";
    if (description && it.quantityMilli && it.quantityMilli > 0 && it.unitPriceCents && it.unitPriceCents > 0) {
      items.push({
        description,
        quantityMilli: it.quantityMilli,
        unitPriceCents: it.unitPriceCents,
        totalCents: lineTotalCents(it.quantityMilli, it.unitPriceCents),
      });
    }
  });
  const totalCents = items.reduce((s, it) => s + it.totalCents, 0);
  if (totalCents > MAX_AMOUNT_CENTS) errors.items = "Total acima do limite permitido.";
  if (items.length === input.items.length && items.length && totalCents <= 0)
    errors.items = "O total deve ser maior que zero.";

  const installments: NormalizedPayable["installments"] = [];
  if (!input.installments.length) errors.installments = "Informe pelo menos um vencimento.";
  input.installments.forEach((ins, i) => {
    if (!isValidISODate(ins.dueDate)) errors[`installments.${i}.dueDate`] = "Informe o vencimento.";
    if (!ins.amountCents || !Number.isInteger(ins.amountCents) || ins.amountCents <= 0)
      errors[`installments.${i}.amount`] = "Valor deve ser maior que zero.";
    if (isValidISODate(ins.dueDate) && ins.amountCents && ins.amountCents > 0)
      installments.push({ id: ins.id ? Number(ins.id) : null, dueDate: ins.dueDate, amountCents: ins.amountCents });
  });
  if (
    !errors.items &&
    installments.length === input.installments.length &&
    items.length === input.items.length &&
    installments.length
  ) {
    const sum = installments.reduce((s, x) => s + x.amountCents, 0);
    if (sum !== totalCents) {
      const diff = (totalCents - sum) / 100;
      errors.installments = `A soma das parcelas (${(sum / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}) deve ser igual ao total do pedido (${(totalCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}). Diferença: ${diff.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.`;
    }
  }

  if (Object.keys(errors).length) throw invalid(errors);
  return {
    supplierId: supplier!.id,
    orderDate: input.orderDate,
    paymentMethod: input.paymentMethod as PaymentMethod,
    reference: cleanText(input.reference, 120),
    notes: cleanMultiline(input.notes),
    defaultExpenseTypeId,
    defaultCategoryId,
    items,
    installments: installments.sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0)),
    totalCents,
  };
}

function insertChildren(db: DB, payableId: number, n: NormalizedPayable) {
  db.$client.prepare("DELETE FROM payable_items WHERE payable_id = ?").run(payableId);
  const insItem = db.$client.prepare(
    `INSERT INTO payable_items (payable_id, position, description, quantity_milli, unit_price_cents, total_cents)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  n.items.forEach((it, i) =>
    insItem.run(payableId, i + 1, it.description, it.quantityMilli, it.unitPriceCents, it.totalCents),
  );
}

// ---------------------------------------------------------------------------
// Escrita

export function createPayable(db: DB, input: PayableInput): { id: number; duplicate: boolean } {
  return db.transaction(
    () => {
      if (input.idempotencyKey) {
        const existing = db.$client
          .prepare("SELECT id FROM payables WHERE idempotency_key = ?")
          .get(input.idempotencyKey) as { id: number } | undefined;
        if (existing) return { id: existing.id, duplicate: true };
      }
      const n = normalizePayable(db, input);
      const r = db.$client
        .prepare(
          `INSERT INTO payables (supplier_id, order_date, payment_method, reference, notes,
             default_expense_type_id, default_category_id, total_cents, idempotency_key)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          n.supplierId,
          n.orderDate,
          n.paymentMethod,
          n.reference,
          n.notes,
          n.defaultExpenseTypeId,
          n.defaultCategoryId,
          n.totalCents,
          input.idempotencyKey ?? null,
        );
      const id = Number(r.lastInsertRowid);
      insertChildren(db, id, n);
      const insInst = db.$client.prepare(
        "INSERT INTO installments (payable_id, number, due_date, amount_cents) VALUES (?, ?, ?, ?)",
      );
      n.installments.forEach((ins, i) => insInst.run(id, i + 1, ins.dueDate, ins.amountCents));
      return { id, duplicate: false };
    },
    { behavior: "immediate" },
  );
}

/**
 * Edita pedido, itens e parcelas. Parcelas com pagamentos não podem ser removidas
 * nem ficar com valor menor que o já pago.
 */
export function updatePayable(db: DB, id: number, input: PayableInput) {
  db.transaction(
    () => {
      const current = db.$client
        .prepare("SELECT id, supplier_id AS supplierId, default_category_id AS defaultCategoryId FROM payables WHERE id = ?")
        .get(id) as { id: number; supplierId: number; defaultCategoryId: number | null } | undefined;
      if (!current) throw new NotFoundError("Conta a pagar não encontrada.");
      const n = normalizePayable(db, input, current);

      const existing = db.$client
        .prepare(
          `SELECT i.id, i.amount_cents AS amountCents,
             COALESCE((SELECT SUM(amount_cents) FROM supplier_payments sp WHERE sp.installment_id = i.id AND sp.voided_at IS NULL), 0) AS paidCents,
             (SELECT COUNT(*) FROM supplier_payments sp WHERE sp.installment_id = i.id) AS paymentCount
           FROM installments i WHERE i.payable_id = ?`,
        )
        .all(id) as { id: number; amountCents: number; paidCents: number; paymentCount: number }[];
      const byId = new Map(existing.map((e) => [e.id, e]));
      const keptIds = new Set(n.installments.filter((x) => x.id).map((x) => x.id!));

      const errors: Record<string, string> = {};
      for (const ins of n.installments) {
        if (ins.id && !byId.has(ins.id)) throw new DomainError("Parcela inválida.");
        const e = ins.id ? byId.get(ins.id) : undefined;
        if (e && ins.amountCents < e.paidCents) {
          errors.installments = "Uma parcela não pode ficar com valor menor que o já pago nela.";
        }
      }
      for (const e of existing) {
        if (!keptIds.has(e.id) && e.paymentCount > 0) {
          errors.installments = "Não é possível remover uma parcela que já tem pagamentos registrados.";
        }
      }
      if (supplierChangedWithPayments(db, id, current.supplierId, n.supplierId)) {
        errors.supplierId = "Não é possível trocar o fornecedor de um pedido com pagamentos registrados.";
      }
      if (Object.keys(errors).length) throw invalid(errors);

      db.$client
        .prepare(
          `UPDATE payables SET supplier_id = ?, order_date = ?, payment_method = ?, reference = ?, notes = ?,
             default_expense_type_id = ?, default_category_id = ?, total_cents = ?, updated_at = ? WHERE id = ?`,
        )
        .run(
          n.supplierId,
          n.orderDate,
          n.paymentMethod,
          n.reference,
          n.notes,
          n.defaultExpenseTypeId,
          n.defaultCategoryId,
          n.totalCents,
          nowISO(),
          id,
        );
      insertChildren(db, id, n);
      for (const e of existing) {
        if (!keptIds.has(e.id)) db.$client.prepare("DELETE FROM installments WHERE id = ?").run(e.id);
      }
      // Renumera por vencimento.
      const upd = db.$client.prepare("UPDATE installments SET number = ?, due_date = ?, amount_cents = ? WHERE id = ?");
      const ins = db.$client.prepare(
        "INSERT INTO installments (payable_id, number, due_date, amount_cents) VALUES (?, ?, ?, ?)",
      );
      n.installments.forEach((x, i) => {
        if (x.id) upd.run(i + 1, x.dueDate, x.amountCents, x.id);
        else ins.run(id, i + 1, x.dueDate, x.amountCents);
      });
    },
    { behavior: "immediate" },
  );
}

function supplierChangedWithPayments(db: DB, payableId: number, from: number, to: number) {
  if (from === to) return false;
  const r = db.$client.prepare("SELECT 1 FROM supplier_payments WHERE payable_id = ? LIMIT 1").get(payableId);
  return Boolean(r);
}

/** Exclui um pedido lançado por engano. Só é possível sem pagamentos registrados. */
export function deletePayable(db: DB, id: number) {
  db.transaction(
    () => {
      if (db.$client.prepare("SELECT 1 FROM supplier_payments WHERE payable_id = ? LIMIT 1").get(id)) {
        throw new DomainError("Este pedido tem pagamentos registrados e não pode ser excluído.");
      }
      const r = db.$client.prepare("DELETE FROM payables WHERE id = ?").run(id);
      if (!r.changes) throw new NotFoundError("Conta a pagar não encontrada.");
    },
    { behavior: "immediate" },
  );
}

// ---------------------------------------------------------------------------
// Leitura

export type InstallmentView = {
  id: number;
  payableId: number;
  number: number;
  dueDate: string;
  amountCents: number;
  paidCents: number;
  outstandingCents: number;
  status: InstallmentStatus;
  overdue: boolean;
};

const INSTALLMENTS_SQL = `
  SELECT i.id, i.payable_id AS payableId, i.number, i.due_date AS dueDate, i.amount_cents AS amountCents,
    COALESCE((SELECT SUM(sp.amount_cents) FROM supplier_payments sp
      WHERE sp.installment_id = i.id AND sp.voided_at IS NULL), 0) AS paidCents
  FROM installments i`;

function toView(r: Omit<InstallmentView, "outstandingCents" | "status" | "overdue">, today: string): InstallmentView {
  const outstandingCents = Math.max(0, r.amountCents - r.paidCents);
  return {
    ...r,
    outstandingCents,
    status: deriveStatus(r.amountCents, r.paidCents),
    overdue: isOverdue(r.dueDate, outstandingCents, today),
  };
}

export function getInstallment(db: DB, id: number, today: string): InstallmentView | undefined {
  const r = db.$client.prepare(`${INSTALLMENTS_SQL} WHERE i.id = ?`).get(id) as
    | Omit<InstallmentView, "outstandingCents" | "status" | "overdue">
    | undefined;
  return r ? toView(r, today) : undefined;
}

export type PayableListRow = {
  id: number;
  supplierId: number;
  supplierName: string;
  supplierArchived: boolean;
  orderDate: string;
  reference: string | null;
  itemSummary: string;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  nextDueDate: string | null;
  status: InstallmentStatus;
  overdue: boolean;
  overdueCents: number;
  installmentCount: number;
};

export type PayableFilters = {
  supplierId?: number | null;
  status?: "a_pagar" | "parcial" | "pago" | "vencido" | "em_aberto" | null;
  dueFrom?: string | null;
  dueTo?: string | null;
};

export function listPayables(db: DB, f: PayableFilters, today: string): PayableListRow[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (f.supplierId) {
    where.push("p.supplier_id = ?");
    args.push(f.supplierId);
  }
  const payables = db.$client
    .prepare(
      `SELECT p.id, p.supplier_id AS supplierId, s.name AS supplierName, (s.archived_at IS NOT NULL) AS supplierArchived,
         p.order_date AS orderDate, p.reference, p.total_cents AS totalCents,
         (SELECT group_concat(description, ', ') FROM (SELECT description FROM payable_items WHERE payable_id = p.id ORDER BY position)) AS itemSummary
       FROM payables p JOIN suppliers s ON s.id = p.supplier_id
       ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY p.order_date DESC, p.id DESC`,
    )
    .all(...args) as (Omit<PayableListRow, "paidCents" | "balanceCents" | "nextDueDate" | "status" | "overdue" | "overdueCents" | "installmentCount" | "supplierArchived"> & { supplierArchived: number })[];
  if (!payables.length) return [];

  const ids = payables.map((p) => p.id);
  const insts = (
    db.$client
      .prepare(`${INSTALLMENTS_SQL} WHERE i.payable_id IN (${ids.map(() => "?").join(",")}) ORDER BY i.due_date, i.number`)
      .all(...ids) as Omit<InstallmentView, "outstandingCents" | "status" | "overdue">[]
  ).map((r) => toView(r, today));
  const byPayable = new Map<number, InstallmentView[]>();
  for (const i of insts) byPayable.set(i.payableId, [...(byPayable.get(i.payableId) ?? []), i]);

  const rows: PayableListRow[] = payables.map((p) => {
    const list = byPayable.get(p.id) ?? [];
    const paidCents = list.reduce((s, i) => s + i.paidCents, 0);
    const open = list.filter((i) => i.outstandingCents > 0);
    return {
      ...p,
      supplierArchived: Boolean(p.supplierArchived),
      itemSummary: p.itemSummary ?? "",
      paidCents,
      balanceCents: open.reduce((s, i) => s + i.outstandingCents, 0),
      nextDueDate: open[0]?.dueDate ?? null,
      status: deriveStatus(p.totalCents, paidCents),
      overdue: list.some((i) => i.overdue),
      overdueCents: list.filter((i) => i.overdue).reduce((s, i) => s + i.outstandingCents, 0),
      installmentCount: list.length,
      _insts: list,
    } as PayableListRow & { _insts: InstallmentView[] };
  });

  return rows
    .filter((r) => {
      if (f.status === "vencido" && !r.overdue) return false;
      if (f.status === "em_aberto" && r.status === "pago") return false;
      if (f.status && !["vencido", "em_aberto"].includes(f.status) && r.status !== f.status) return false;
      if (f.dueFrom || f.dueTo) {
        const insts = (r as PayableListRow & { _insts: InstallmentView[] })._insts;
        return insts.some(
          (i) => (!f.dueFrom || i.dueDate >= f.dueFrom) && (!f.dueTo || i.dueDate <= f.dueTo),
        );
      }
      return true;
    })
    .map((r) => {
      const { _insts, ...rest } = r as PayableListRow & { _insts: InstallmentView[] };
      void _insts;
      return rest;
    });
}

export type PaymentView = {
  id: number;
  installmentId: number;
  installmentNumber: number;
  paidDate: string;
  amountCents: number;
  method: PaymentMethod;
  expenseTypeId: string;
  expenseTypeLabel: string;
  categoryId: number;
  categoryName: string;
  categoryArchived: number;
  notes: string | null;
  voidedAt: string | null;
  cashMovementId: number | null;
  payableId: number;
  supplierId: number;
  supplierName: string;
  createdAt: string;
  updatedAt: string;
  revisionCount: number;
};

export const PAYMENTS_SQL = `
  SELECT sp.id, sp.installment_id AS installmentId, i.number AS installmentNumber, sp.paid_date AS paidDate,
    sp.amount_cents AS amountCents, sp.method, sp.expense_type_id AS expenseTypeId, et.label AS expenseTypeLabel,
    sp.category_id AS categoryId, c.name AS categoryName, (c.archived_at IS NOT NULL) AS categoryArchived,
    sp.notes, sp.voided_at AS voidedAt, m.id AS cashMovementId, sp.payable_id AS payableId,
    sp.supplier_id AS supplierId, s.name AS supplierName, sp.created_at AS createdAt, sp.updated_at AS updatedAt,
    (SELECT COUNT(*) FROM supplier_payment_revisions r WHERE r.supplier_payment_id = sp.id) AS revisionCount
  FROM supplier_payments sp
  JOIN installments i ON i.id = sp.installment_id
  JOIN expense_types et ON et.id = sp.expense_type_id
  JOIN categories c ON c.id = sp.category_id
  JOIN suppliers s ON s.id = sp.supplier_id
  LEFT JOIN cash_movements m ON m.supplier_payment_id = sp.id`;

export function getPayableDetail(db: DB, id: number, today: string) {
  const p = db.$client
    .prepare(
      `SELECT p.id, p.supplier_id AS supplierId, s.name AS supplierName, (s.archived_at IS NOT NULL) AS supplierArchived,
         p.order_date AS orderDate, p.payment_method AS paymentMethod, p.reference, p.notes,
         p.default_expense_type_id AS defaultExpenseTypeId, et.label AS defaultExpenseTypeLabel,
         p.default_category_id AS defaultCategoryId, c.name AS defaultCategoryName,
         p.total_cents AS totalCents, p.created_at AS createdAt, p.updated_at AS updatedAt
       FROM payables p JOIN suppliers s ON s.id = p.supplier_id
       LEFT JOIN expense_types et ON et.id = p.default_expense_type_id
       LEFT JOIN categories c ON c.id = p.default_category_id
       WHERE p.id = ?`,
    )
    .get(id) as
    | {
        id: number;
        supplierId: number;
        supplierName: string;
        supplierArchived: number;
        orderDate: string;
        paymentMethod: PaymentMethod;
        reference: string | null;
        notes: string | null;
        defaultExpenseTypeId: string | null;
        defaultExpenseTypeLabel: string | null;
        defaultCategoryId: number | null;
        defaultCategoryName: string | null;
        totalCents: number;
        createdAt: string;
        updatedAt: string;
      }
    | undefined;
  if (!p) return undefined;
  const items = db.$client
    .prepare(
      `SELECT id, description, quantity_milli AS quantityMilli, unit_price_cents AS unitPriceCents, total_cents AS totalCents
       FROM payable_items WHERE payable_id = ? ORDER BY position`,
    )
    .all(id) as { id: number; description: string; quantityMilli: number; unitPriceCents: number; totalCents: number }[];
  const installments = (
    db.$client.prepare(`${INSTALLMENTS_SQL} WHERE i.payable_id = ? ORDER BY i.number`).all(id) as Omit<
      InstallmentView,
      "outstandingCents" | "status" | "overdue"
    >[]
  ).map((r) => toView(r, today));
  const payments = db.$client
    .prepare(`${PAYMENTS_SQL} WHERE sp.payable_id = ? ORDER BY sp.paid_date DESC, sp.id DESC`)
    .all(id) as PaymentView[];
  const paidCents = installments.reduce((s, i) => s + i.paidCents, 0);
  const balanceCents = installments.reduce((s, i) => s + i.outstandingCents, 0);
  return {
    ...p,
    supplierArchived: Boolean(p.supplierArchived),
    items,
    installments,
    payments,
    paidCents,
    balanceCents,
    status: deriveStatus(p.totalCents, paidCents),
    overdue: installments.some((i) => i.overdue),
    nextDueDate: installments.find((i) => i.outstandingCents > 0)?.dueDate ?? null,
    hasPayments: payments.length > 0,
  };
}

export type PayableDetail = NonNullable<ReturnType<typeof getPayableDetail>>;

/** Parcelas em aberto (vencidas e a vencer) para a visão geral e o resumo financeiro. */
export function openObligations(db: DB, today: string, opts: { supplierId?: number } = {}) {
  const rows = (
    db.$client
      .prepare(
        `${INSTALLMENTS_SQL.replace("FROM installments i", ", p.supplier_id AS supplierId, s.name AS supplierName, p.reference AS reference, (SELECT COUNT(*) FROM installments x WHERE x.payable_id = i.payable_id) AS installmentCount FROM installments i JOIN payables p ON p.id = i.payable_id JOIN suppliers s ON s.id = p.supplier_id")}
         ${opts.supplierId ? "WHERE p.supplier_id = ?" : ""}
         ORDER BY i.due_date, i.id`,
      )
      .all(...(opts.supplierId ? [opts.supplierId] : [])) as (Omit<InstallmentView, "outstandingCents" | "status" | "overdue"> & {
      supplierId: number;
      supplierName: string;
      reference: string | null;
      installmentCount: number;
    })[]
  )
    .map((r) => ({ ...r, ...toView(r, today) }))
    .filter((r) => r.outstandingCents > 0);
  const overdue = rows.filter((r) => r.overdue);
  const upcoming = rows.filter((r) => !r.overdue);
  return {
    overdue,
    upcoming,
    totals: {
      overdueCents: overdue.reduce((s, r) => s + r.outstandingCents, 0),
      overdueCount: overdue.length,
      upcomingCents: upcoming.reduce((s, r) => s + r.outstandingCents, 0),
      upcomingCount: upcoming.length,
      nextDueDate: upcoming[0]?.dueDate ?? null,
    },
  };
}
