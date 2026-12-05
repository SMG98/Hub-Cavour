import Link from "next/link";
import type { ReactNode } from "react";
import { getDb } from "@/db/client";
import { IconArrow, IconCustomers, IconFinance, IconProducts, IconSuppliers } from "@/components/icons";
import { CavourLogo } from "@/components/logo";
import { DateBR, Money, Section, Stat, TableWrap } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { TIME_ZONE, addDays, currentMonth, formatMonthBR, monthRange, todayISO } from "@/lib/dates";
import { openObligations } from "@/modules/contas-a-pagar/payables";
import { computeSummary } from "@/modules/financeiro/summary";
import { customerOverview } from "@/modules/clientes/customers";
import { catalogOverview } from "@/modules/produtos/products";

export const metadata = { title: "Visão geral" };

function greeting(now: Date) {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", hourCycle: "h23" }).format(now));
  return h < 5 ? "Boa noite" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

function longDate(now: Date) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
}

function ModuleCard({ href, icon, title, kicker, cta, children }: { href: string; icon: ReactNode; title: string; kicker?: string; cta: string; children: ReactNode }) {
  return (
    <Link href={href} className="card card-interactive group flex flex-col p-6 focus-visible:ring-4 focus-visible:ring-ink-700/20 focus-visible:outline-none">
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-ink-900 text-silver-200 shadow-[0_8px_18px_-10px_rgba(5,8,15,0.9)] transition-transform duration-500 ease-(--ease-lux) group-hover:scale-105 group-hover:-rotate-3 [&>svg]:size-5">
          {icon}
        </span>
        {kicker && <span className="eyebrow">{kicker}</span>}
      </div>
      <h2 className="mt-5 font-display text-[1.7rem] leading-none font-semibold text-ink-900">{title}</h2>
      <div className="mt-4 flex-1 text-sm">{children}</div>
      <p className="mt-5 flex items-center gap-2 border-t border-line pt-4 text-sm font-medium text-ink-700">
        {cta}
        <IconArrow className="size-4 transition-transform duration-300 ease-(--ease-lux) group-hover:translate-x-1" />
      </p>
    </Link>
  );
}

function Kpi({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold tracking-[0.2em] text-silver-400 uppercase">{label}</dt>
      <dd className="mt-1.5 truncate text-xl font-semibold tracking-tight text-white tabular-nums sm:text-2xl">{children}</dd>
    </div>
  );
}

export default async function HomePage() {
  const db = getDb();
  const user = await requireOwner();
  const now = new Date();
  const today = todayISO(now);
  const ob = openObligations(db, today);
  const soon = ob.upcoming.filter((r) => r.dueDate <= addDays(today, 14));
  const month = currentMonth();
  const { start, end } = monthRange(month);
  const s = computeSummary(db, start, end, today);
  const due = [...ob.overdue, ...soon];
  const dueSoonCents = due.reduce((t, r) => t + r.outstandingCents, 0);
  const list = due.slice(0, 8);
  const cs = customerOverview(db);
  const ps = catalogOverview(db);
  const firstName = user.name.trim().split(/\s+/)[0];

  return (
    <>
      <section className="surface-ink animate-enter px-6 py-8 sm:px-10 sm:py-10">
        <CavourLogo title="" className="pointer-events-none absolute -right-10 -bottom-16 -z-10 h-72 w-auto text-white/[0.04] sm:h-96" />
        <p className="eyebrow text-silver-400!">Painel executivo · {formatMonthBR(month)}</p>
        <h1 className="mt-3 font-display text-5xl leading-none font-semibold tracking-[-0.01em] sm:text-6xl">Visão geral</h1>
        <p className="mt-3 text-sm text-silver-300 sm:text-base">
          {greeting(now)}{firstName ? `, ${firstName}` : ""}. Hoje é {longDate(now)}.
        </p>
        <dl className="mt-8 grid grid-cols-2 [&_.text-red-700]:text-red-300 gap-x-6 gap-y-5 border-t border-white/10 pt-6 sm:grid-cols-4">
          <Kpi label="Saldo do mês"><Money cents={s.closingCents} /></Kpi>
          <Kpi label="Entradas"><Money cents={s.receiptsCents} /></Kpi>
          <Kpi label="A pagar em 14 dias"><Money cents={dueSoonCents} /></Kpi>
          <Kpi label="Pedidos em andamento">{cs.inProgress}</Kpi>
        </dl>
      </section>

      <div className="stagger mt-8 grid gap-5 md:grid-cols-2 2xl:grid-cols-4">
        <ModuleCard href="/financeiro" icon={<IconFinance />} title="Financeiro" kicker={formatMonthBR(month)} cta="Fluxo de caixa, pró-labore e contas">
          <dl className="grid grid-cols-3 gap-3">
            <div><dt className="text-xs text-stone-500">Entradas</dt><dd className="mt-0.5 font-semibold text-ink-900"><Money cents={s.receiptsCents} /></dd></div>
            <div><dt className="text-xs text-stone-500">Saídas</dt><dd className="mt-0.5 font-semibold text-ink-900"><Money cents={s.outflowsCents} /></dd></div>
            <div><dt className="text-xs text-stone-500">Saldo</dt><dd className="mt-0.5 font-semibold text-ink-900"><Money cents={s.closingCents} /></dd></div>
          </dl>
        </ModuleCard>
        <ModuleCard href="/fornecedores" icon={<IconSuppliers />} title="Fornecedores" cta="Abrir fornecedores">
          <p className="text-stone-600">Cadastro, pedidos, pagamentos e saldos em aberto por fornecedor.</p>
        </ModuleCard>
        <ModuleCard href="/clientes" icon={<IconCustomers />} title="Clientes" cta="Cadastro, pedidos e desejos">
          <dl className="grid grid-cols-3 gap-3">
            <div><dt className="text-xs text-stone-500">Clientes</dt><dd className="mt-0.5 font-semibold text-ink-900">{cs.customers}</dd></div>
            <div><dt className="text-xs text-stone-500">Em andamento</dt><dd className="mt-0.5 font-semibold text-ink-900">{cs.inProgress}</dd></div>
            <div><dt className="text-xs text-stone-500">Desejos</dt><dd className="mt-0.5 font-semibold text-ink-900">{cs.wished}</dd></div>
          </dl>
        </ModuleCard>
        <ModuleCard href="/produtos" icon={<IconProducts />} title="Produtos" cta="Catálogo, fotos e estoque">
          <dl className="grid grid-cols-3 gap-3">
            <div><dt className="text-xs text-stone-500">Modelos</dt><dd className="mt-0.5 font-semibold text-ink-900">{ps.products}</dd></div>
            <div><dt className="text-xs text-stone-500">Peças</dt><dd className="mt-0.5 font-semibold text-ink-900">{ps.pieces}</dd></div>
            <div><dt className="text-xs text-stone-500">Repor</dt><dd className={`mt-0.5 font-semibold ${ps.lowVariants + ps.outVariants ? "text-amber-700" : "text-ink-900"}`}>{ps.lowVariants + ps.outVariants}</dd></div>
          </dl>
        </ModuleCard>
      </div>

      <Section title="Pagamentos a fornecedores">
        <div className="stagger grid gap-4 sm:grid-cols-3">
          <Stat label="Vencido" tone={ob.totals.overdueCents ? "negative" : "default"} value={<Money cents={ob.totals.overdueCents} />} hint={`${ob.totals.overdueCount} parcela(s)`} />
          <Stat label="A vencer" value={<Money cents={ob.totals.upcomingCents} />} hint={`${ob.totals.upcomingCount} parcela(s)`} />
          <Stat label="Próximo vencimento" value={<DateBR iso={ob.totals.nextDueDate} />} />
        </div>
      <div className="mt-4">
        {list.length ? (
          <TableWrap>
            <table className="table">
              <thead>
                <tr><th>Vencimento</th><th>Fornecedor</th><th>Parcela</th><th className="num">Em aberto</th><th></th></tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <DateBR iso={r.dueDate} />
                      {r.overdue && <span className="badge ml-2 bg-red-100 text-red-800">Vencido</span>}
                    </td>
                    <td>{r.supplierName}</td>
                    <td>{r.number}/{r.installmentCount}{r.reference ? ` · ${r.reference}` : ""}</td>
                    <td className="num"><Money cents={r.outstandingCents} /></td>
                    <td className="text-right">
                      <Link className="link" href={`/financeiro/contas-a-pagar/${r.payableId}/pagar?parcela=${r.id}`}>Registrar pagamento</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : (
          <p className="card p-4 text-sm text-stone-600">
            Nenhuma parcela vencida ou vencendo nos próximos 14 dias.{" "}
            <Link href="/financeiro/contas-a-pagar/nova" className="link">Nova conta a pagar</Link>
          </p>
        )}
      </div>
      </Section>
    </>
  );
}
