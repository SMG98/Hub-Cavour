"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { HUB_INTRO_COOKIE } from "@/lib/hub-intro";
import { getSession, verifyCredentials } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (!email || !password) {
    return { error: "Informe e-mail e senha.", values: { email }, nonce: Date.now() };
  }
  const user = await verifyCredentials(email, password);
  if (user === "locked") {
    return { error: "Muitas tentativas. Aguarde alguns minutos e tente de novo.", values: { email }, nonce: Date.now() };
  }
  if (!user) return { error: "E-mail ou senha incorretos.", values: { email }, nonce: Date.now() };
  const session = await getSession();
  session.userId = user.id;
  session.issuedAt = Date.now();
  await session.save();
  // Marca que o próximo carregamento do hub deve abrir com a animação de entrada (só logo após o login).
  (await cookies()).set(HUB_INTRO_COOKIE, "1", { path: "/", maxAge: 60, sameSite: "lax" });
  redirect("/");
}

export async function logoutAction() {
  const session = await getSession();
  session.destroy();
  redirect("/login");
}
