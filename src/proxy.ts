import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";

/**
 * Filtro rápido: sem cookie de sessão, manda para o login.
 * A verificação real (assinatura e usuário no banco) acontece no servidor,
 * em `requireOwner()`, antes de qualquer leitura ou alteração de dados.
 */
export function proxy(request: NextRequest) {
  // Ações de servidor seguem adiante: `requireOwner()` recusa e redireciona o cliente para o login.
  if (!request.cookies.has(SESSION_COOKIE) && !request.headers.has("next-action")) {
    const url = new URL("/login", request.url);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
