import { AreaTabs } from "@/components/tabs";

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
      <AreaTabs label="Financeiro" tabs={TABS} />
      {children}
    </>
  );
}
