import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { loginAction } from "@/actions/auth";
import { CavourLogo } from "@/components/logo";
import { ActionForm, SubmitButton, TextField } from "@/components/form";
import { currentUser, hasOwner } from "@/lib/auth";
import fundo from "./fundo-login.jpg";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  const configured = hasOwner();
  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-[#0a0f1c] px-4 py-10 lg:justify-end lg:px-0">
      {/* Fachada da loja CAVOUR: tela cheia no celular, painel à esquerda no computador. */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 lg:right-auto lg:w-[62%]"
      >
        <Image
          src={fundo}
          alt=""
          fill
          priority
          placeholder="blur"
          sizes="(min-width: 1024px) 62vw, 100vw"
          className="object-cover object-[55%_center]"
        />
        {/* Véu escuro: no celular cobre tudo para o formulário ficar legível; no computador só funde a foto com o painel. */}
        <div className="absolute inset-0 bg-[#0a0f1c]/60 lg:bg-transparent lg:bg-linear-to-r lg:from-transparent lg:from-70% lg:to-[#0a0f1c]" />
      </div>
      <div className="flex w-full justify-center lg:w-[38%]">
        <div className="w-full max-w-sm">
          <div className="rounded-2xl bg-white p-7 shadow-2xl shadow-black/50">
            <div className="mb-6 text-center">
              <CavourLogo className="mx-auto mb-3 h-16 w-auto text-stone-900" />
              <h1 className="text-xl font-semibold">Cavour Hub</h1>
              <p className="text-sm text-stone-500">
                Acesso restrito ao proprietário
              </p>
            </div>
            {configured ? (
              <ActionForm action={loginAction} ariaLabel="Entrar">
                <TextField
                  name="email"
                  label="E-mail"
                  type="email"
                  autoComplete="username"
                  required
                  autoFocus
                />
                <TextField
                  name="password"
                  label="Senha"
                  type="password"
                  autoComplete="current-password"
                  required
                />
                <SubmitButton>Entrar</SubmitButton>
              </ActionForm>
            ) : (
              <div className="space-y-2 text-sm">
                <p className="font-medium">Nenhum proprietário configurado.</p>
                <p className="text-stone-600">
                  No terminal do servidor, rode{" "}
                  <code className="rounded bg-stone-100 px-1">
                    npm run owner:setup
                  </code>{" "}
                  para criar o acesso com uma senha sua. Depois recarregue esta
                  página.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
