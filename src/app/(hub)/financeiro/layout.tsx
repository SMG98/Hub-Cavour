import { NavLink } from "@/components/nav";

const TABS = [
  { href: "/financeiro", label: "Resumo", exact: true },
  { href: "/financeiro/fluxo-de-caixa", label: "Fluxo de caixa" },
  { href: "/financeiro/pro-labore", label: "Pró-labore" },
  { href: "/financeiro/contas-a-pagar", label: "Contas a pagar" },
  { href: "/financeiro/categorias", label: "Categorias" },
];

export default function FinanceiroLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <nav aria-label="Financeiro" className="mb-6 flex gap-5 overflow-x-auto border-b border-stone-200">
        {TABS.map((t) => (
          <NavLink key={t.href} href={t.href} exact={t.exact} variant="tab">
            {t.label}
          </NavLink>
        ))}
      </nav>
      {children}
    </>
  );
}
