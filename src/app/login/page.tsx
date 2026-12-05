import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { loginAction } from "@/actions/auth";
import { IntroSoundPrimer } from "@/components/intro-sound-primer";
import { CavourLogo } from "@/components/logo";
import { ActionForm, SubmitButton, TextField } from "@/components/form";
import { currentUser, hasOwner } from "@/lib/auth";
import fundo from "./fundo-login.jpg";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  const configured = hasOwner();
  return (
    <main className="relative isolate flex min-h-dvh items-start justify-center overflow-hidden bg-[#0a0f1c] px-4 pt-[37dvh] pb-10 lg:items-center lg:justify-end lg:px-0 lg:py-10">
      {/* Fachada da loja CAVOUR: faixa no topo no celular (letreiro inteiro à vista), painel à esquerda no computador. */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 -z-10 h-[40dvh] lg:inset-y-0 lg:right-auto lg:h-auto lg:w-[68%]"
      >
        <Image
          src={fundo}
          alt=""
          fill
          priority
          placeholder="blur"
          sizes="(min-width: 1024px) 68vw, 100vw"
          className="object-cover object-[50%_49%] lg:object-[50%_49%]"
        />
        {/* Véu: no celular funde a base da foto com o fundo escuro; no computador funde a foto com o painel à direita. */}
        <div className="absolute inset-0 bg-linear-to-b from-transparent from-55% to-[#0a0f1c] lg:bg-linear-to-r lg:from-90%" />
      </div>
      <div className="flex w-full justify-center lg:w-[32%]">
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
              <>
              <IntroSoundPrimer />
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
              </>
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
