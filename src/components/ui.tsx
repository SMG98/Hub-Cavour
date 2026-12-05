import Link from "next/link";
import type { ReactNode } from "react";
import { formatDateBR } from "@/lib/dates";
import type { OrderStatus } from "@/db/schema";
import { ORDER_STATUS_LABELS, STATUS_LABELS, type InstallmentStatus } from "@/lib/labels";
import { formatBRL } from "@/lib/money";
import { CavourLogo } from "@/components/logo";
import { IconBack } from "@/components/icons";

export function PageHeader({ title, description, actions, back }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-8">
      {back ? (
        <Link href={back.href} className="group mb-3 inline-flex items-center gap-1.5 text-sm text-stone-500 transition-colors hover:text-ink-900">
          <IconBack className="size-4 transition-transform duration-300 ease-(--ease-lux) group-hover:-translate-x-1" />
          {back.label}
        </Link>
      ) : (
        <span aria-hidden className="rule-silver mb-4" />
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[2.15rem] leading-[1.05] font-semibold tracking-[-0.01em] text-ink-900 sm:text-[2.6rem]">{title}</h1>
          {description && <div className="mt-2 text-sm text-stone-600">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Money({ cents, className = "", signed = false }: { cents: number | null | undefined; className?: string; signed?: boolean }) {
  if (cents == null) return <span className={className}>—</span>;
  const neg = cents < 0;
  return (
    <span className={`tabular-nums ${neg ? "text-red-700" : ""} ${className}`}>
      {signed && cents > 0 ? "+" : ""}
      {formatBRL(cents)}
    </span>
  );
}

export function DateBR({ iso }: { iso: string | null | undefined }) {
  return <span className="tabular-nums whitespace-nowrap">{iso ? formatDateBR(iso) : "—"}</span>;
}

export function Stat({ label, value, hint, tone = "default" }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "default" | "positive" | "negative" | "warning" }) {
  const toneClass = { default: "text-ink-900", positive: "text-emerald-700", negative: "text-red-700", warning: "text-amber-700" }[tone];
  const barClass = { default: "from-ink-700 via-silver-400", positive: "from-emerald-600 via-emerald-300", negative: "from-red-600 via-red-300", warning: "from-amber-500 via-amber-300" }[tone];
  return (
    <div className="card card-interactive relative overflow-hidden p-5">
      <span aria-hidden className={`absolute inset-x-0 top-0 h-0.5 bg-linear-to-r ${barClass} to-transparent`} />
      <div className="text-[11px] font-semibold tracking-[0.14em] text-stone-500 uppercase">{label}</div>
      <div className={`mt-2 text-[1.45rem] leading-tight font-semibold tracking-tight tabular-nums ${toneClass}`}>{value}</div>
      {hint && <div className="mt-1.5 text-xs leading-relaxed text-stone-500">{hint}</div>}
    </div>
  );
}

export function StatusBadge({ status, overdue }: { status: InstallmentStatus; overdue?: boolean }) {
  const cls = {
    a_pagar: "bg-silver-100 text-ink-700",
    parcial: "bg-sky-100 text-sky-800",
    pago: "bg-emerald-100 text-emerald-800",
  }[status];
  return (
    <span className="inline-flex flex-wrap gap-1">
      <span className={`badge ${cls}`}>{STATUS_LABELS[status]}</span>
      {overdue && <span className="badge bg-red-100 text-red-800">Vencido</span>}
    </span>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <CavourLogo title="" className="mb-4 h-12 w-auto text-silver-300" />
      <p className="font-display text-xl font-semibold text-ink-900">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-stone-600">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="card overflow-x-auto">{children}</div>;
}

export function Section({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-2xl font-semibold text-ink-900">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const cls = {
    entregue: "bg-emerald-100 text-emerald-800",
    em_andamento: "bg-sky-100 text-sky-800",
    desejado: "bg-amber-100 text-amber-900",
  }[status];
  return <span className={`badge ${cls}`}>{ORDER_STATUS_LABELS[status]}</span>;
}

/** Selo de estoque: zerado (vermelho), baixo (âmbar) ou quantidade. */
export function StockBadge({ stock, threshold, suffix = "" }: { stock: number; threshold: number; suffix?: string }) {
  if (stock <= 0) return <span className="badge bg-red-100 text-red-800 tabular-nums">{stock < 0 ? `${stock}${suffix}` : "Esgotado"}</span>;
  if (threshold > 0 && stock <= threshold) return <span className="badge bg-amber-100 text-amber-900 tabular-nums">{stock}{suffix} · baixo</span>;
  return <span className="badge bg-emerald-50 text-emerald-800 tabular-nums">{stock}{suffix}</span>;
}

/** "69,5%" com uma casa. */
export function Percent({ value, className = "" }: { value: number | null | undefined; className?: string }) {
  if (value == null) return <span className={className}>—</span>;
  return <span className={`tabular-nums ${value < 0 ? "text-red-700" : ""} ${className}`}>{value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</span>;
}
