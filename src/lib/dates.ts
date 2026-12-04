/** Datas de negócio como `YYYY-MM-DD`, sempre no fuso America/Sao_Paulo. */
export const TIME_ZONE = "America/Sao_Paulo";

const isoFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Hoje em São Paulo. `now` pode ser injetado em testes. */
export function todayISO(now: Date = new Date()): string {
  return isoFmt.format(now);
}

export function isValidISODate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidMonth(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

export function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

const MONTHS = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

export function formatMonthBR(ym: string | null | undefined): string {
  if (!ym) return "";
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[m - 1]}/${y}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

export function monthRange(ym: string): { start: string; end: string } {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${ym}-01`, end: `${ym}-${String(last).padStart(2, "0")}` };
}

export function currentMonth(now: Date = new Date()): string {
  return todayISO(now).slice(0, 7);
}

export function shiftMonth(ym: string, delta: number): string {
  return addMonths(`${ym}-01`, delta).slice(0, 7);
}

/**
 * Lê um período de parâmetros de URL. Aceita `mes=YYYY-MM` ou `de`/`ate`.
 * Padrão: mês corrente em São Paulo.
 */
export function resolvePeriod(params: { mes?: string; de?: string; ate?: string }, now: Date = new Date()) {
  if (isValidISODate(params.de) && isValidISODate(params.ate) && params.de <= params.ate) {
    return { start: params.de, end: params.ate, month: null as string | null };
  }
  const month = isValidMonth(params.mes) ? params.mes : currentMonth(now);
  return { ...monthRange(month), month };
}
