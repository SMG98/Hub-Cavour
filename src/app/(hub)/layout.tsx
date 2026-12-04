import Link from "next/link";
import { logoutAction } from "@/actions/auth";
import { NavLink } from "@/components/nav";
import { requireOwner } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Casca compartilhada do hub. Novas áreas entram aqui ao lado de Financeiro, Fornecedores e Clientes. */
const AREAS = [
  { href: "/", label: "Visão geral", exact: true },
  { href: "/financeiro", label: "Financeiro" },
  { href: "/fornecedores", label: "Fornecedores" },
  { href: "/clientes", label: "Clientes" },
];

export default async function HubLayout({ children }: { children: React.ReactNode }) {
  const user = await requireOwner();
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-2 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700 font-serif text-white">C</span>
            <span className="hidden sm:inline">Cavour Hub</span>
          </Link>
          <nav aria-label="Áreas" className="-mx-1 flex flex-1 gap-1 overflow-x-auto px-1">
            {AREAS.map((a) => (
              <NavLink key={a.href} href={a.href} exact={a.exact}>
                {a.label}
              </NavLink>
            ))}
          </nav>
          <form action={logoutAction} className="shrink-0">
            <button className="btn btn-ghost btn-sm" title={user.email}>
              Sair
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
