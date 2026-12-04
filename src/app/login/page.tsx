import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loginAction } from "@/actions/auth";
import { ActionForm, SubmitButton, TextField } from "@/components/form";
import { currentUser, hasOwner } from "@/lib/auth";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  const configured = hasOwner();
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-700 font-serif text-2xl text-white">C</div>
          <h1 className="text-xl font-semibold">Cavour Hub</h1>
          <p className="text-sm text-stone-500">Acesso restrito ao proprietário</p>
        </div>
        <div className="card p-6">
          {configured ? (
            <ActionForm action={loginAction} ariaLabel="Entrar">
              <TextField name="email" label="E-mail" type="email" autoComplete="username" required autoFocus />
              <TextField name="password" label="Senha" type="password" autoComplete="current-password" required />
              <SubmitButton>Entrar</SubmitButton>
            </ActionForm>
          ) : (
            <div className="space-y-2 text-sm">
              <p className="font-medium">Nenhum proprietário configurado.</p>
              <p className="text-stone-600">
                No terminal do servidor, rode <code className="rounded bg-stone-100 px-1">npm run owner:setup</code> para
                criar o acesso com uma senha sua. Depois recarregue esta página.
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
