import type { DB } from "@/db/client";
import { PAYMENT_METHODS, type PaymentMethod } from "@/db/schema";
import { DomainError, invalid, NotFoundError, cleanMultiline, nowISO } from "@/lib/errors";
import { formatBRL } from "@/lib/money";
import { assertExpenseType, resolveCategory } from "@/modules/financeiro/categories";
import { validateAmount, validateDate } from "@/modules/financeiro/ledger";
import { PAYMENTS_SQL, type PaymentView } from "./payables";

export type PaymentInput = {
  paidDate: string;
  amountCents: number | null;
  method: string;
  expenseTypeId: string | null;
  categoryId?: number | string | null;
  newCategoryName?: string | null;
  notes?: string | null;
};

type InstallmentCtx = {
  id: number;
  payableId: number;
  number: number;
  amountCents: number;
  supplierId: number;
  supplierName: string;
  reference: string | null;
  installmentCount: number;
};

function loadInstallment(db: DB, installmentId: number): InstallmentCtx {
  const r = db.$client
    .prepare(
      `SELECT i.id, i.payable_id AS payableId, i.number, i.amount_cents AS amountCents,
         p.supplier_id AS supplierId, s.name AS supplierName, p.reference,
         (SELECT COUNT(*) FROM installments x WHERE x.payable_id = i.payable_id) AS installmentCount
       FROM installments i JOIN payables p ON p.id = i.payable_id JOIN suppliers s ON s.id = p.supplier_id
       WHERE i.id = ?`,
    )
    .get(installmentId) as InstallmentCtx | undefined;
  if (!r) throw new NotFoundError("Parcela não encontrada.");
  return r;
}

/** Valor já pago na parcela (pagamentos ativos), opcionalmente ignorando um pagamento em correção. */
function paidOn(db: DB, installmentId: number, excludePaymentId?: number): number {
  const r = db.$client
    .prepare(
      `SELECT COALESCE(SUM(amount_cents), 0) AS v FROM supplier_payments
       WHERE installment_id = ? AND voided_at IS NULL ${excludePaymentId ? "AND id <> ?" : ""}`,
    )
    .get(...(excludePaymentId ? [installmentId, excludePaymentId] : [installmentId])) as { v: number };
  return r.v;
}

function movementDescription(ctx: InstallmentCtx) {
  const ref = ctx.reference ? `pedido ${ctx.reference}` : `pedido nº ${ctx.payableId}`;
  return `Pagamento a ${ctx.supplierName} — ${ref}, parcela ${ctx.number}/${ctx.installmentCount}`;
}

function normalize(db: DB, input: PaymentInput, keepCategoryId: number | null) {
  const errors: Record<string, string> = {};
  const tryField = <T,>(fn: () => T): T | undefined => {
    try {
      return fn();
    } catch (e) {
      if (!(e instanceof DomainError)) throw e;
      Object.assign(errors, e.fieldErrors);
    }
  };
  const paidDate = tryField(() => validateDate(input.paidDate, "paidDate", "a data do pagamento"));
  const amountCents = tryField(() => validateAmount(input.amountCents));
  if (!PAYMENT_METHODS.includes(input.method as PaymentMethod)) errors.method = "Escolha a forma de pagamento.";
  const expenseTypeId = tryField(() => assertExpenseType(db, input.expenseTypeId));
  let categoryId: number | undefined;
  if (Object.keys(errors).length === 0) {
    categoryId = tryField(() =>
      resolveCategory(db, { categoryId: input.categoryId, newCategoryName: input.newCategoryName, keepId: keepCategoryId }),
    );
  }
  if (Object.keys(errors).length) throw invalid(errors);
  return {
    paidDate: paidDate!,
    amountCents: amountCents!,
    method: input.method as PaymentMethod,
    expenseTypeId: expenseTypeId!,
    categoryId: categoryId!,
    notes: cleanMultiline(input.notes, 500),
  };
}

function overpayError(outstanding: number): DomainError {
  const msg =
    outstanding <= 0
      ? "Esta parcela já está quitada."
      : `O valor é maior que o saldo em aberto da parcela (${formatBRL(outstanding)}).`;
  return new DomainError(msg, { amount: msg });
}

function snapshot(db: DB, paymentId: number) {
  const p = db.$client.prepare("SELECT * FROM supplier_payments WHERE id = ?").get(paymentId);
  return JSON.stringify(p);
}

function addRevision(db: DB, paymentId: number, action: "created" | "updated" | "voided") {
  db.$client
    .prepare("INSERT INTO supplier_payment_revisions (supplier_payment_id, action, snapshot) VALUES (?, ?, ?)")
    .run(paymentId, action, snapshot(db, paymentId));
}

/**
 * Registra um pagamento (total ou parcial) de uma parcela e a despesa vinculada no caixa,
 * na mesma transação. A transação é IMMEDIATE (trava de escrita do SQLite), então o saldo
 * da parcela é conferido no momento da gravação e envios simultâneos não pagam a mais.
 * Reenvio com a mesma `idempotencyKey` devolve o pagamento já gravado, sem duplicar.
 */
export function recordPayment(
  db: DB,
  installmentId: number,
  idempotencyKey: string,
  input: PaymentInput,
): { id: number; duplicate: boolean } {
  if (!idempotencyKey || idempotencyKey.length < 8) throw new DomainError("Envio inválido. Recarregue a página.");
  return db.transaction(
    () => {
      const existing = db.$client
        .prepare("SELECT id, installment_id AS installmentId FROM supplier_payments WHERE idempotency_key = ?")
        .get(idempotencyKey) as { id: number; installmentId: number } | undefined;
      if (existing) {
        if (existing.installmentId !== installmentId) throw new DomainError("Envio inválido. Recarregue a página.");
        return { id: existing.id, duplicate: true };
      }
      const ctx = loadInstallment(db, installmentId);
      const n = normalize(db, input, null);
      const outstanding = ctx.amountCents - paidOn(db, installmentId);
      if (n.amountCents > outstanding) throw overpayError(outstanding);

      const r = db.$client
        .prepare(
          `INSERT INTO supplier_payments (installment_id, payable_id, supplier_id, paid_date, amount_cents, method,
             expense_type_id, category_id, notes, idempotency_key)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(ctx.id, ctx.payableId, ctx.supplierId, n.paidDate, n.amountCents, n.method, n.expenseTypeId, n.categoryId, n.notes, idempotencyKey);
      const paymentId = Number(r.lastInsertRowid);
      db.$client
        .prepare(
          `INSERT INTO cash_movements (kind, date, amount_cents, description, expense_type_id, category_id, supplier_id, supplier_payment_id)
           VALUES ('despesa', ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(n.paidDate, n.amountCents, movementDescription(ctx), n.expenseTypeId, n.categoryId, ctx.supplierId, paymentId);
      addRevision(db, paymentId, "created");
      return { id: paymentId, duplicate: false };
    },
    { behavior: "immediate" },
  );
}

function loadPayment(db: DB, id: number) {
  const p = db.$client
    .prepare(
      "SELECT id, installment_id AS installmentId, category_id AS categoryId, voided_at AS voidedAt FROM supplier_payments WHERE id = ?",
    )
    .get(id) as { id: number; installmentId: number; categoryId: number; voidedAt: string | null } | undefined;
  if (!p) throw new NotFoundError("Pagamento não encontrado.");
  if (p.voidedAt) throw new DomainError("Este pagamento foi estornado e não pode ser alterado.");
  return p;
}

/** Corrige um pagamento: atualiza pagamento, despesa no caixa e saldo da parcela juntos e guarda o histórico. */
export function updatePayment(db: DB, id: number, input: PaymentInput) {
  db.transaction(
    () => {
      const current = loadPayment(db, id);
      const ctx = loadInstallment(db, current.installmentId);
      const n = normalize(db, input, current.categoryId);
      const outstanding = ctx.amountCents - paidOn(db, ctx.id, id);
      if (n.amountCents > outstanding) throw overpayError(outstanding);
      const now = nowISO();
      db.$client
        .prepare(
          `UPDATE supplier_payments SET paid_date = ?, amount_cents = ?, method = ?, expense_type_id = ?, category_id = ?,
             notes = ?, updated_at = ? WHERE id = ?`,
        )
        .run(n.paidDate, n.amountCents, n.method, n.expenseTypeId, n.categoryId, n.notes, now, id);
      const m = db.$client
        .prepare(
          `UPDATE cash_movements SET date = ?, amount_cents = ?, description = ?, expense_type_id = ?, category_id = ?, updated_at = ?
           WHERE supplier_payment_id = ?`,
        )
        .run(n.paidDate, n.amountCents, movementDescription(ctx), n.expenseTypeId, n.categoryId, now, id);
      if (m.changes !== 1) throw new Error("Despesa vinculada ao pagamento não encontrada.");
      addRevision(db, id, "updated");
    },
    { behavior: "immediate" },
  );
}

/** Estorna um pagamento lançado por engano: sai do caixa e volta ao saldo da parcela. O registro fica no histórico. */
export function voidPayment(db: DB, id: number) {
  db.transaction(
    () => {
      loadPayment(db, id);
      const now = nowISO();
      db.$client.prepare("UPDATE supplier_payments SET voided_at = ?, updated_at = ? WHERE id = ?").run(now, now, id);
      db.$client
        .prepare("UPDATE cash_movements SET voided_at = ?, updated_at = ? WHERE supplier_payment_id = ?")
        .run(now, now, id);
      addRevision(db, id, "voided");
    },
    { behavior: "immediate" },
  );
}

export function getPayment(db: DB, id: number): PaymentView | undefined {
  return db.$client.prepare(`${PAYMENTS_SQL} WHERE sp.id = ?`).get(id) as PaymentView | undefined;
}

export function listPaymentsForSupplier(db: DB, supplierId: number): PaymentView[] {
  return db.$client
    .prepare(`${PAYMENTS_SQL} WHERE sp.supplier_id = ? ORDER BY sp.paid_date DESC, sp.id DESC`)
    .all(supplierId) as PaymentView[];
}

export function listRevisions(db: DB, paymentId: number) {
  return (
    db.$client
      .prepare(
        "SELECT id, action, snapshot, created_at AS createdAt FROM supplier_payment_revisions WHERE supplier_payment_id = ? ORDER BY id",
      )
      .all(paymentId) as { id: number; action: "created" | "updated" | "voided"; snapshot: string; createdAt: string }[]
  ).map((r) => ({ ...r, data: JSON.parse(r.snapshot) as Record<string, unknown> }));
}
