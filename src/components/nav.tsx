"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children, exact = false, variant = "main" }: { href: string; children: React.ReactNode; exact?: boolean; variant?: "main" | "tab" }) {
  const path = usePathname();
  const active = exact ? path === href : path === href || path.startsWith(href + "/");
  if (variant === "tab") {
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`border-b-2 px-1 pb-2 text-sm font-medium whitespace-nowrap ${
          active ? "border-brand-700 text-brand-800" : "border-transparent text-stone-500 hover:text-stone-800"
        }`}
      >
        {children}
      </Link>
    );
  }
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap ${
        active ? "bg-brand-100 text-brand-800" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
      }`}
    >
      {children}
    </Link>
  );
}
