import { AreaTabs } from "@/components/tabs";

const TABS = [
  { href: "/clientes", label: "Clientes", exact: true },
  { href: "/clientes/pedidos", label: "Pedidos" },
  { href: "/clientes/desejos", label: "Lista de desejos" },
];

export default function ClientesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AreaTabs label="Clientes" tabs={TABS} />
      {children}
    </>
  );
}
