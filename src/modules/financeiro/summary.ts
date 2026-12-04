import type { DB } from "@/db/client";
import { addDays, isValidISODate } from "@/lib/dates";
import { DomainError, nowISO } from "@/lib/errors";
import { openObligations } from "@/modules/contas-a-pagar/payables";

export type Baseline = { date: string; amountCents: number };

const BASELINE_KEY = "cash_baseline";

export function getBaseline(db: DB): Baseline | null {
  const row = db.$client.prepare("SELECT value FROM settings WHERE key = ?").get(BASELINE_KEY) as
    | { value: string }
    | undefined;
  if (!row) return null;
  try {
    const v = JSON.parse(row.value);
    if (isValidISODate(v.date) && Number.isInteger(v.amountCents)) return v;
  } catch {
    /* configuração corrompida: tratada como vazia */
  }
  return null;
}

/** Define (ou remove, com `null`) o saldo inicial de caixa a partir de uma data. Pode ser negativo. */
export function setBaseline(db: DB, baseline: Baseline | null) {
  if (baseline === null) {
    db.$client.prepare("DELETE FROM settings WHERE key = ?").run(BASELINE_KEY);
    return;
  }
  if (!isValidISODate(baseline.date)) {
    throw new DomainError("Informe a data de início.", { date: "Informe a data de início." });
  }
  if (!Number.isInteger(baseline.amountCents)) {
    throw new DomainError("Informe o saldo inicial.", { amount: "Informe o saldo inicial." });
  }
  db.$client
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .run(BASELINE_KEY, JSON.stringify(baseline), nowISO());
}

const SIGNED = "CASE kind WHEN 'entrada' THEN amount_cents ELSE -amount_cents END";

/** Soma das movimentações (entradas − saídas) com data em [from, to]. `from` nulo = desde o início. */
function netBetween(db: DB, from: string | null, to: string): number {
  const row = db.$client
    .prepare(
      `SELECT COALESCE(SUM(${SIGNED}), 0) AS v FROM cash_movements
       WHERE voided_at IS NULL AND date <= ? ${from ? "AND date >= ?" : ""}`,
    )
    .get(...(from ? [to, from] : [to])) as { v: number };
  return row.v;
}

export type BalanceResult = {
  openingCents: number | null;
  closingCents: number | null;
  /** Quando preenchido, o saldo final foi calculado a partir desta data-base (o período começa antes dela). */
  closingFromBaseline: string | null;
  /** O período termina antes da data-base: não há saldos. */
  beforeBaseline: boolean;
};

/**
 * Regras de saldo:
 * - Sem saldo inicial configurado: zero antes da primeira movimentação.
 * - Com saldo inicial (valor A em B): abertura = A + movimentações de B até o dia anterior ao período;
 *   fechamento = A + movimentações de B até o último dia do período.
 * - Período começa antes de B: abertura indisponível; fechamento rotulado "a partir de B".
 * - Período termina antes de B: sem saldos.
 */
export function computeBalances(db: DB, start: string, end: string, baseline = getBaseline(db)): BalanceResult {
  if (!baseline) {
    const opening = netBetween(db, null, addDays(start, -1));
    return {
      openingCents: opening,
      closingCents: opening + netBetween(db, start, end),
      closingFromBaseline: null,
      beforeBaseline: false,
    };
  }
  if (end < baseline.date) {
    return { openingCents: null, closingCents: null, closingFromBaseline: null, beforeBaseline: true };
  }
  const closing = baseline.amountCents + netBetween(db, baseline.date, end);
  if (start < baseline.date) {
    return { openingCents: null, closingCents: closing, closingFromBaseline: baseline.date, beforeBaseline: false };
  }
  const opening = baseline.amountCents + netBetween(db, baseline.date, addDays(start, -1));
  return { openingCents: opening, closingCents: closing, closingFromBaseline: null, beforeBaseline: false };
}

export type FinancialSummary = BalanceResult & {
  start: string;
  end: string;
  receiptsCents: number;
  outflowsCents: number;
  netCents: number;
  outflowsByType: { key: string; label: string; cents: number }[];
  expensesByCategory: { id: number; name: string; archived: boolean; cents: number; count: number }[];
  obligations: ReturnType<typeof openObligations>["totals"];
  baseline: Baseline | null;
};

export function computeSummary(db: DB, start: string, end: string, today: string): FinancialSummary {
  const baseline = getBaseline(db);
  const balances = computeBalances(db, start, end, baseline);
  const totals = db.$client
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN kind = 'entrada' THEN amount_cents END), 0) AS receipts,
         COALESCE(SUM(CASE WHEN kind <> 'entrada' THEN amount_cents END), 0) AS outflows,
         COALESCE(SUM(CASE WHEN kind = 'pro_labore' THEN amount_cents END), 0) AS proLabore
       FROM cash_movements WHERE voided_at IS NULL AND date >= ? AND date <= ?`,
    )
    .get(start, end) as { receipts: number; outflows: number; proLabore: number };

  const byType = db.$client
    .prepare(
      `SELECT et.id AS key, et.label AS label, COALESCE(SUM(m.amount_cents), 0) AS cents
       FROM expense_types et
       LEFT JOIN cash_movements m ON m.expense_type_id = et.id AND m.kind = 'despesa'
         AND m.voided_at IS NULL AND m.date >= ? AND m.date <= ?
       GROUP BY et.id ORDER BY et.sort_order`,
    )
    .all(start, end) as { key: string; label: string; cents: number }[];

  const byCategory = db.$client
    .prepare(
      `SELECT c.id, c.name, (c.archived_at IS NOT NULL) AS archived, SUM(m.amount_cents) AS cents, COUNT(*) AS count
       FROM cash_movements m JOIN categories c ON c.id = m.category_id
       WHERE m.kind = 'despesa' AND m.voided_at IS NULL AND m.date >= ? AND m.date <= ?
       GROUP BY c.id ORDER BY cents DESC, c.name`,
    )
    .all(start, end) as { id: number; name: string; archived: number; cents: number; count: number }[];

  return {
    ...balances,
    start,
    end,
    baseline,
    receiptsCents: totals.receipts,
    outflowsCents: totals.outflows,
    netCents: totals.receipts - totals.outflows,
    outflowsByType: [...byType, { key: "pro_labore", label: "Pró-labore", cents: totals.proLabore }],
    expensesByCategory: byCategory.map((c) => ({ ...c, archived: Boolean(c.archived) })),
    obligations: openObligations(db, today).totals,
  };
}

export function proLaboreTotal(db: DB, start: string, end: string): number {
  const r = db.$client
    .prepare(
      `SELECT COALESCE(SUM(amount_cents), 0) AS v FROM cash_movements
       WHERE kind = 'pro_labore' AND voided_at IS NULL AND date >= ? AND date <= ?`,
    )
    .get(start, end) as { v: number };
  return r.v;
}
