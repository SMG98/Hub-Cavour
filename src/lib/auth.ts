import "server-only";
import bcrypt from "bcryptjs";
import { getIronSession } from "iron-session";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db/client";
import { sessionOptions, type SessionData } from "./session";

export type Owner = { id: number; name: string; email: string };

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), sessionOptions());
}

/** Usuário da sessão atual, conferido no banco. */
export const currentUser = cache(async (): Promise<Owner | null> => {
  const session = await getSession();
  if (!session.userId) return null;
  const user = getDb()
    .$client.prepare("SELECT id, name, email FROM users WHERE id = ? AND role = 'owner'")
    .get(session.userId) as Owner | undefined;
  return user ?? null;
});

/**
 * Proteção de servidor: toda leitura de página e toda ação chamam isto.
 * Sem sessão válida, redireciona para o login (ações não executam nada).
 */
export async function requireOwner(): Promise<Owner> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

export function hasOwner(): boolean {
  return Boolean(getDb().$client.prepare("SELECT 1 FROM users LIMIT 1").get());
}

// Limite simples de tentativas de login por e-mail (em memória, por processo).
const attempts = new Map<string, { count: number; until: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 10 * 60 * 1000;

export async function verifyCredentials(email: string, password: string): Promise<Owner | "locked" | null> {
  const key = email.toLowerCase();
  const now = Date.now();
  const a = attempts.get(key);
  if (a && a.until > now && a.count >= MAX_ATTEMPTS) return "locked";
  const row = getDb()
    .$client.prepare("SELECT id, name, email, password_hash AS hash FROM users WHERE email = ? COLLATE NOCASE")
    .get(key) as (Owner & { hash: string }) | undefined;
  // Compara mesmo sem usuário para não revelar quais e-mails existem pelo tempo de resposta.
  const ok = await bcrypt.compare(password, row?.hash ?? "$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
  if (!row || !ok) {
    const cur = a && a.until > now ? a : { count: 0, until: now + WINDOW_MS };
    attempts.set(key, { count: cur.count + 1, until: cur.until });
    return null;
  }
  attempts.delete(key);
  return { id: row.id, name: row.name, email: row.email };
}
