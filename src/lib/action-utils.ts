import "server-only";
import { DomainError } from "./errors";
import type { FormState } from "./form-state";
import { parseMoneyToCents } from "./money";

export function formValues(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$ACTION")) out[k] = v;
  return out;
}

export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function optStr(fd: FormData, key: string): string | null {
  return str(fd, key) || null;
}

export function intOrNull(fd: FormData, key: string): number | null {
  const n = Number(str(fd, key));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Valor em reais digitado → centavos; inválido vira null (a regra de negócio acusa o erro). */
export function money(fd: FormData, key: string): number | null {
  return parseMoneyToCents(str(fd, key));
}

/** Executa a regra de negócio e converte DomainError em estado do formulário. `redirect()` passa adiante. */
export async function handle(fd: FormData, fn: () => Promise<FormState | void> | FormState | void): Promise<FormState> {
  try {
    const r = await fn();
    return r ?? { ok: "Salvo.", nonce: Date.now() };
  } catch (e) {
    if (e instanceof DomainError) {
      return { error: e.message, fieldErrors: e.fieldErrors, values: formValues(fd), nonce: Date.now() };
    }
    throw e;
  }
}
