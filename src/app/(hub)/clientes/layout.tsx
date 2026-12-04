import { NavLink } from "@/components/nav";

const TABS = [
  { href: "/clientes", label: "Clientes", exact: true },
  { href: "/clientes/pedidos", label: "Pedidos" },
  { href: "/clientes/desejos", label: "Lista de desejos" },
];

export default function ClientesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <nav aria-label="Clientes" className="mb-6 flex gap-5 overflow-x-auto border-b border-stone-200">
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
