import { cookies } from "next/headers";
import Link from "next/link";
import { logoutAction } from "@/actions/auth";
import { IconCustomers, IconFinance, IconLogout, IconOverview, IconProducts, IconSuppliers } from "@/components/icons";
import { HubIntro } from "@/components/hub-intro";
import { JazzAutoplay, JazzPlayer } from "@/components/jazz-player";
import { CavourWordmark } from "@/components/logo";
import { NavLink } from "@/components/nav";
import { requireOwner } from "@/lib/auth";
import { HUB_INTRO_COOKIE } from "@/lib/hub-intro";

export const dynamic = "force-dynamic";

/** Casca compartilhada do hub. Novas áreas entram aqui ao lado de Financeiro, Fornecedores, Clientes e Produtos. */
const AREAS = [
  { href: "/", label: "Visão geral", exact: true, icon: <IconOverview /> },
  { href: "/financeiro", label: "Financeiro", icon: <IconFinance /> },
  { href: "/fornecedores", label: "Fornecedores", icon: <IconSuppliers /> },
  { href: "/clientes", label: "Clientes", icon: <IconCustomers /> },
  { href: "/produtos", label: "Produtos", icon: <IconProducts /> },
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "C";
}

export default async function HubLayout({ children }: { children: React.ReactNode }) {
  const user = await requireOwner();
  const justLoggedIn = (await cookies()).has(HUB_INTRO_COOKIE);
  return (
    <div className="min-h-dvh lg:flex">
      {justLoggedIn ? <HubIntro name={user.name} /> : null}
      <JazzAutoplay afterIntro={justLoggedIn} />
      {/* Barra lateral escura no computador; no celular vira barra superior com as áreas roláveis. */}
      <aside className="sticky top-0 z-20 bg-ink-900 text-white shadow-[0_10px_30px_-20px_rgba(5,8,15,0.9)] lg:flex lg:h-dvh lg:w-64 lg:shrink-0 lg:flex-col lg:shadow-none">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-0 bg-[radial-gradient(120%_60%_at_0%_0%,rgba(93,112,160,0.22),transparent_60%)]"
        />
        <div className="relative flex items-center justify-between px-4 py-3 lg:px-6 lg:pt-8 lg:pb-9">
          <Link href="/" aria-label="Cavour Hub, visão geral" className="group rounded-md focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none">
            <CavourWordmark />
          </Link>
          <div className="flex items-center gap-1 lg:hidden">
            <JazzPlayer variant="compact" />
            <form action={logoutAction}>
              <button className="btn btn-sm text-silver-300 hover:bg-white/10 hover:text-white" title={user.email}>
                <IconLogout className="size-4" />
                Sair
              </button>
            </form>
          </div>
        </div>

        <div className="relative hidden px-6 pb-2 lg:block">
          <p className="eyebrow text-silver-500!">Gestão</p>
        </div>
        <nav
          aria-label="Áreas"
          className="relative flex gap-1 overflow-x-auto px-3 pb-3 [scrollbar-width:none] lg:flex-1 lg:flex-col lg:overflow-visible lg:pb-0"
        >
          {AREAS.map((a) => (
            <NavLink key={a.href} href={a.href} exact={a.exact} icon={a.icon}>
              {a.label}
            </NavLink>
          ))}
        </nav>

        <div className="relative hidden lg:block">
          <JazzPlayer variant="sidebar" />
        </div>

        <div className="relative hidden border-t border-white/8 p-4 lg:block">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="font-brand grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-br from-silver-200 to-silver-400 text-sm text-ink-900 shadow-inner"
            >
              {initials(user.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-silver-400">Proprietário</p>
            </div>
            <form action={logoutAction}>
              <button
                className="btn btn-sm text-silver-300 hover:bg-white/10 hover:text-white"
                title={`Sair (${user.email})`}
              >
                <IconLogout className="size-4" />
                Sair
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}
