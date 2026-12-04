"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export function NavLink({
  href,
  children,
  exact = false,
  variant = "main",
  icon,
}: {
  href: string;
  children: ReactNode;
  exact?: boolean;
  variant?: "main" | "tab";
  icon?: ReactNode;
}) {
  const path = usePathname();
  const active = exact ? path === href : path === href || path.startsWith(href + "/");
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={variant === "tab" ? "tab-link" : "side-link"}>
      {icon}
      {children}
    </Link>
  );
}
