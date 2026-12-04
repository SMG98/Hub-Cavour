/** Erro de regra de negócio, com mensagens em português para o formulário. */
export class DomainError extends Error {
  constructor(
    message: string,
    public fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export class NotFoundError extends DomainError {
  constructor(message = "Registro não encontrado.") {
    super(message);
    this.name = "NotFoundError";
  }
}

export function nowISO() {
  return new Date().toISOString();
}

export function cleanText(v: unknown, max = 500): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s+/g, " ");
  return t ? t.slice(0, max) : null;
}

export function cleanMultiline(v: unknown, max = 2000): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

/** Erro de validação com vários campos; com um só campo, usa a mensagem dele. */
export function invalid(errors: Record<string, string>): DomainError {
  const values = Object.values(errors);
  return new DomainError(values.length === 1 ? values[0] : "Revise os campos destacados.", errors);
}
