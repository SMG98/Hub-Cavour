import { NavLink } from "@/components/nav";

/** Abas de uma área (Financeiro, Clientes…), com sublinhado animado. */
export function AreaTabs({ label, tabs }: { label: string; tabs: { href: string; label: string; exact?: boolean }[] }) {
  return (
    <nav aria-label={label} className="mb-8 flex gap-6 overflow-x-auto border-b border-line [scrollbar-width:none]">
      {tabs.map((t) => (
        <NavLink key={t.href} href={t.href} exact={t.exact} variant="tab">
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}
