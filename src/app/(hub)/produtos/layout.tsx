import { AreaTabs } from "@/components/tabs";

const TABS = [
  { href: "/produtos", label: "Catálogo", exact: true },
  { href: "/produtos/estoque", label: "Estoque" },
];

export default function ProdutosLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AreaTabs label="Produtos" tabs={TABS} />
      {children}
    </>
  );
}
