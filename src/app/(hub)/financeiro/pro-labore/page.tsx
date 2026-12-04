import Link from "next/link";
import { getDb } from "@/db/client";
import { PeriodPicker } from "@/components/period-picker";
import { DateBR, EmptyState, Money, PageHeader, Stat, TableWrap } from "@/components/ui";
import { formatMonthBR, resolvePeriod } from "@/lib/dates";
import { listMovements } from "@/modules/financeiro/ledger";

export const metadata = { title: "Pró-labore" };

export default async function ProLaborePage({ searchParams }: { searchParams: Promise<{ mes?: string; de?: string; ate?: string }> }) {
  const period = resolvePeriod(await searchParams);
  const rows = listMovements(getDb(), { start: period.start, end: period.end, kind: "pro_labore" });
  const total = rows.reduce((s, r) => s + r.amountCents, 0);
  return (
    <>
      <PageHeader
        title="Pró-labore"
        description="Retiradas do proprietário. Entram no caixa como saída própria, separada das despesas."
        actions={<Link href="/financeiro/fluxo-de-caixa/novo?tipo=pro_labore" className="btn btn-primary">Registrar pró-labore</Link>}
      />
      <PeriodPicker basePath="/financeiro/pro-labore" period={period} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Total no período" value={<Money cents={total} />} hint={`${rows.length} pagamento(s)`} />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title="Nenhum pró-labore neste período."
          action={<Link href="/financeiro/fluxo-de-caixa/novo?tipo=pro_labore" className="btn btn-primary">Registrar pró-labore</Link>}
        />
      ) : (
        <TableWrap>
          <table className="table">
            <thead>
              <tr><th>Data</th><th>Descrição / recebedor</th><th>Mês de referência</th><th className="num">Valor</th><th><span className="sr-only">Ações</span></th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><DateBR iso={r.date} /></td>
                  <td>{r.description}</td>
                  <td className="capitalize">{r.referenceMonth ? formatMonthBR(r.referenceMonth) : <span className="text-stone-400">—</span>}</td>
                  <td className="num"><Money cents={r.amountCents} /></td>
                  <td className="text-right"><Link className="link text-xs" href={`/financeiro/fluxo-de-caixa/${r.id}`}>Editar</Link></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold"><td colSpan={3} className="px-3 py-2">Total</td><td className="num px-3 py-2"><Money cents={total} /></td><td /></tr>
            </tfoot>
          </table>
        </TableWrap>
      )}
    </>
  );
}
