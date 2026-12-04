import Link from "next/link";
import { getDb } from "@/db/client";
import { DateBR, Money, PageHeader, Stat, TableWrap } from "@/components/ui";
import { addDays, currentMonth, formatMonthBR, monthRange, todayISO } from "@/lib/dates";
import { openObligations } from "@/modules/contas-a-pagar/payables";
import { computeSummary } from "@/modules/financeiro/summary";
import { customerOverview } from "@/modules/clientes/customers";

export const metadata = { title: "Visão geral" };

export default async function HomePage() {
  const db = getDb();
  const today = todayISO();
  const ob = openObligations(db, today);
  const soon = ob.upcoming.filter((r) => r.dueDate <= addDays(today, 14));
  const month = currentMonth();
  const { start, end } = monthRange(month);
  const s = computeSummary(db, start, end, today);
  const list = [...ob.overdue, ...soon].slice(0, 8);
  const cs = customerOverview(db);

  return (
    <>
      <PageHeader title="Visão geral" description={<>Hoje é <DateBR iso={today} />.</>} />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Link href="/financeiro" className="card block p-5 transition hover:border-brand-600">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-semibold">Financeiro</h2>
            <span className="text-sm text-stone-500 capitalize">{formatMonthBR(month)}</span>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
            <div><dt className="text-stone-500">Entradas</dt><dd className="font-medium"><Money cents={s.receiptsCents} /></dd></div>
            <div><dt className="text-stone-500">Saídas</dt><dd className="font-medium"><Money cents={s.outflowsCents} /></dd></div>
            <div><dt className="text-stone-500">Saldo</dt><dd className="font-medium"><Money cents={s.closingCents} /></dd></div>
          </dl>
          <p className="mt-3 text-sm text-brand-700">Fluxo de caixa, pró-labore, contas a pagar e categorias →</p>
        </Link>
        <Link href="/fornecedores" className="card block p-5 transition hover:border-brand-600">
          <h2 className="text-lg font-semibold">Fornecedores</h2>
          <p className="mt-3 text-sm text-stone-600">Cadastro, pedidos, pagamentos e saldos em aberto por fornecedor.</p>
          <p className="mt-3 text-sm text-brand-700">Abrir fornecedores →</p>
        </Link>
        <Link href="/clientes" className="card block p-5 transition hover:border-brand-600">
          <h2 className="text-lg font-semibold">Clientes</h2>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
            <div><dt className="text-stone-500">Clientes</dt><dd className="font-medium">{cs.customers}</dd></div>
            <div><dt className="text-stone-500">Em andamento</dt><dd className="font-medium">{cs.inProgress}</dd></div>
            <div><dt className="text-stone-500">Desejos</dt><dd className="font-medium">{cs.wished}</dd></div>
          </dl>
          <p className="mt-3 text-sm text-brand-700">Cadastro, pedidos e lista de desejos →</p>
        </Link>
      </div>

      <h2 className="mt-8 mb-3 text-lg font-semibold">Pagamentos a fornecedores</h2>
      <div className="grid gap-4 sm:grid-cols-3">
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
    </>
  );
}
