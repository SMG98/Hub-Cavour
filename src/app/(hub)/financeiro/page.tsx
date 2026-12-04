import Link from "next/link";
import { getDb } from "@/db/client";
import { PeriodPicker } from "@/components/period-picker";
import { QuickActions } from "@/components/quick-actions";
import { DateBR, Money, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { formatDateBR, resolvePeriod, todayISO } from "@/lib/dates";
import { computeSummary } from "@/modules/financeiro/summary";

export const metadata = { title: "Financeiro" };

type SP = Promise<{ mes?: string; de?: string; ate?: string }>;

export default async function ResumoPage({ searchParams }: { searchParams: SP }) {
  const period = resolvePeriod(await searchParams);
  const today = todayISO();
  const s = computeSummary(getDb(), period.start, period.end, today);
  const hasMovements = s.receiptsCents > 0 || s.outflowsCents > 0;

  const openingHint = s.beforeBaseline
    ? `Período anterior ao saldo inicial (${formatDateBR(s.baseline!.date)})`
    : s.openingCents == null
      ? `Indisponível: o período começa antes do saldo inicial (${formatDateBR(s.baseline!.date)})`
      : s.baseline
        ? `A partir do saldo inicial de ${formatDateBR(s.baseline.date)}`
        : "Sem saldo inicial configurado (parte de zero)";
  const closingHint = s.beforeBaseline
    ? "Sem saldo para este período"
    : s.closingFromBaseline
      ? `Calculado a partir de ${formatDateBR(s.closingFromBaseline)}`
      : undefined;

  return (
    <>
      <PageHeader title="Resumo financeiro" actions={<QuickActions />} />
      <PeriodPicker basePath="/financeiro" period={period} />

      <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Stat label="Saldo inicial" value={<Money cents={s.openingCents} />} hint={openingHint} />
        <Stat label="Entradas recebidas" tone="positive" value={<Money cents={s.receiptsCents} />} />
        <Stat label="Saídas pagas" value={<Money cents={s.outflowsCents} />} />
        <Stat label="Movimentação líquida" tone={s.netCents < 0 ? "negative" : "default"} value={<Money cents={s.netCents} signed />} hint="Entradas − saídas pagas" />
        <Stat label="Saldo final" value={<Money cents={s.closingCents} />} hint={closingHint} />
      </div>
      <p className="mt-2 text-sm text-stone-500">
        {s.baseline ? (
          <>Saldo inicial de caixa: <Money cents={s.baseline.amountCents} /> em <DateBR iso={s.baseline.date} />. </>
        ) : (
          <>Nenhum saldo inicial de caixa configurado. </>
        )}
        <Link href="/financeiro/saldo-inicial" className="link">{s.baseline ? "Alterar" : "Configurar saldo inicial"}</Link>
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 font-display text-2xl font-semibold text-ink-900">Saídas pagas por tipo</h2>
          <TableWrap>
            <table className="table">
              <tbody>
                {s.outflowsByType.map((t) => (
                  <tr key={t.key}>
                    <td>
                      <Link className="link" href={t.key === "pro_labore" ? `/financeiro/pro-labore?de=${s.start}&ate=${s.end}` : `/financeiro/fluxo-de-caixa?de=${s.start}&ate=${s.end}&tipoDespesa=${t.key}`}>
                        {t.label}
                      </Link>
                    </td>
                    <td className="num"><Money cents={t.cents} /></td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td>Total</td>
                  <td className="num"><Money cents={s.outflowsCents} /></td>
                </tr>
              </tbody>
            </table>
          </TableWrap>
        </section>
        <section>
          <h2 className="mb-3 font-display text-2xl font-semibold text-ink-900">Despesas por categoria</h2>
          {s.expensesByCategory.length ? (
            <TableWrap>
              <table className="table">
                <tbody>
                  {s.expensesByCategory.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link className="link" href={`/financeiro/fluxo-de-caixa?de=${s.start}&ate=${s.end}&categoria=${c.id}`}>{c.name}</Link>
                        {c.archived && <span className="badge ml-2 bg-stone-100 text-stone-600">arquivada</span>}
                      </td>
                      <td className="num"><Money cents={c.cents} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : (
            <p className="card p-4 text-sm text-stone-600">Nenhuma despesa no período.</p>
          )}
        </section>
      </div>

      <Section title="Obrigações com fornecedores" actions={<Link href="/financeiro/contas-a-pagar?status=em_aberto" className="link text-sm">Ver contas a pagar</Link>}>
        <div className="stagger grid gap-4 sm:grid-cols-2">
          <Stat label="Vencido" tone={s.obligations.overdueCents ? "negative" : "default"} value={<Money cents={s.obligations.overdueCents} />} hint={`${s.obligations.overdueCount} parcela(s) em aberto com vencimento antes de hoje`} />
          <Stat label="A vencer" value={<Money cents={s.obligations.upcomingCents} />} hint={s.obligations.nextDueDate ? `Próximo vencimento: ${formatDateBR(s.obligations.nextDueDate)}` : "Nenhuma parcela a vencer"} />
        </div>
        <p className="mt-2 text-xs text-stone-500">Valores em aberto não entram no caixa; cada pagamento entra na data em que foi registrado.</p>
      </Section>

      {!hasMovements && (
        <div className="mt-8 alert-info">
          Nenhuma movimentação neste período. Comece registrando uma <Link className="link" href="/financeiro/fluxo-de-caixa/novo?tipo=entrada">entrada</Link> ou uma{" "}
          <Link className="link" href="/financeiro/fluxo-de-caixa/novo?tipo=despesa">despesa</Link>.
        </div>
      )}
    </>
  );
}
