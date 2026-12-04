/**
 * Dinheiro em centavos inteiros.
 * Regra de arredondamento única: meio para cima (half-up) no centavo,
 * aplicada ao total de cada item (quantidade × preço unitário).
 */

/** Converte texto digitado ("1.234,56", "1234.56", "R$ 10") em centavos. Retorna null se inválido. */
export function parseMoneyToCents(input: string | null | undefined): number | null {
  if (input == null) return null;
  let s = String(input).trim().replace(/\s/g, "").replace(/^R\$/i, "");
  if (!s) return null;
  if (s.startsWith("-")) return null;
  const hasComma = s.includes(",");
  if (hasComma) {
    // Formato brasileiro: ponto é milhar, vírgula é decimal.
    s = s.replace(/\./g, "").replace(",", ".");
  } else if ((s.match(/\./g) ?? []).length > 1) {
    s = s.replace(/\./g, "");
  } else if (/^\d{1,3}\.\d{3}$/.test(s)) {
    // "1.000" = mil reais
    s = s.replace(".", "");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [int, dec = ""] = s.split(".");
  const cents = Number(int) * 100 + Number(dec.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return cents;
}

/** Converte quantidade ("2", "1,5", "0.25") em milésimos. */
export function parseQuantityToMilli(input: string | null | undefined): number | null {
  if (input == null) return null;
  const s = String(input).trim().replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return null;
  const [int, dec = ""] = s.split(".");
  const milli = Number(int) * 1000 + Number(dec.padEnd(3, "0"));
  return Number.isSafeInteger(milli) ? milli : null;
}

/** Total do item em centavos: quantidade (milésimos) × preço, arredondado meio para cima. */
export function lineTotalCents(quantityMilli: number, unitPriceCents: number): number {
  // Inteiros: evita erro de ponto flutuante. (q*p + 500) / 1000, truncado.
  const product = BigInt(quantityMilli) * BigInt(unitPriceCents);
  return Number((product + 500n) / 1000n);
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatBRL(cents: number): string {
  return brl.format(cents / 100);
}

/** Valor para preencher um campo de formulário ("1234,56"). */
export function centsToInput(cents: number | null | undefined): string {
  if (cents == null) return "";
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

export function formatQuantity(milli: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(milli / 1000);
}

export function quantityToInput(milli: number): string {
  return formatQuantity(milli).replace(/\./g, "");
}
