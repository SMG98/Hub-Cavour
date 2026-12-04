import Link from "next/link";
import { notFound } from "next/navigation";
import { deletePayableAction } from "@/actions/contas-a-pagar";
import { ConfirmAction } from "@/components/form";
import { DateBR, Money, PageHeader, Section, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { getDb } from "@/db/client";
import { todayISO } from "@/lib/dates";
import { PAYMENT_METHOD_LABELS } from "@/lib/labels";
import { formatQuantity } from "@/lib/money";
import { getPayableDetail } from "@/modules/contas-a-pagar/payables";

export const metadata = { title: "Conta a pagar" };

export default async function ContaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ salvo?: string; pago?: string }> }) {
  const p = getPayableDetail(getDb(), Number((await params).id), todayISO());
  if (!p) notFound();
  const sp = await searchParams;
  return (
    <>
      <PageHeader
        title={`Pedido nº ${p.id} — ${p.supplierName}`}
        back={{ href: "/financeiro/contas-a-pagar", label: "Contas a pagar" }}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>Pedido em <DateBR iso={p.orderDate} /></span>
            {p.reference && <span>Ref.: {p.reference}</span>}
            <span>Combinado: {PAYMENT_METHOD_LABELS[p.paymentMethod]}</span>
            <StatusBadge status={p.status} overdue={p.overdue} />
          </span>
        }
        actions={
          <>
            {p.balanceCents > 0 && <Link href={`/financeiro/contas-a-pagar/${p.id}/pagar`} className="btn btn-primary">Registrar pagamento</Link>}
            <Link href={`/financeiro/contas-a-pagar/${p.id}/editar`} className="btn btn-secondary">Editar</Link>
            {!p.hasPayments && <ConfirmAction action={deletePayableAction} fields={{ id: p.id }} label="Excluir" confirmLabel="Confirmar exclusão" variant="danger" />}
          </>
        }
      />
      {sp.salvo && <div role="status" className="alert-ok mb-4">Conta a pagar salva.</div>}
      {sp.pago && <div role="status" className="alert-ok mb-4">Pagamento registrado e lançado no fluxo de caixa.</div>}

      <div className="stagger grid gap-4 sm:grid-cols-4">
        <Stat label="Total" value={<Money cents={p.totalCents} />} />
        <Stat label="Pago" value={<Money cents={p.paidCents} />} />
        <Stat label="Saldo a pagar" value={<Money cents={p.balanceCents} />} tone={p.overdue ? "negative" : "default"} />
        <Stat label="Próximo vencimento" value={<DateBR iso={p.nextDueDate} />} />
      </div>

      <Section title="Itens">
        <TableWrap>
          <table className="table">
            <thead><tr><th>Descrição</th><th className="num">Qtd.</th><th className="num">Preço unit.</th><th className="num">Total</th></tr></thead>
            <tbody>
              {p.items.map((i) => (
                <tr key={i.id}><td>{i.description}</td><td className="num">{formatQuantity(i.quantityMilli)}</td><td className="num"><Money cents={i.unitPriceCents} /></td><td className="num"><Money cents={i.totalCents} /></td></tr>
              ))}
            </tbody>
            <tfoot><tr className="font-semibold"><td colSpan={3} className="px-3 py-2">Total</td><td className="num px-3 py-2"><Money cents={p.totalCents} /></td></tr></tfoot>
          </table>
        </TableWrap>
      </Section>

      <Section title="Parcelas">
        <TableWrap>
          <table className="table">
            <thead><tr><th>Parcela</th><th>Vencimento</th><th className="num">Valor</th><th className="num">Pago</th><th className="num">Em aberto</th><th>Status</th><th><span className="sr-only">Ações</span></th></tr></thead>
            <tbody>
              {p.installments.map((i) => (
                <tr key={i.id} data-testid={`installment-${i.number}`}>
                  <td>{i.number}/{p.installments.length}</td>
                  <td><DateBR iso={i.dueDate} /></td>
                  <td className="num"><Money cents={i.amountCents} /></td>
                  <td className="num"><Money cents={i.paidCents} /></td>
                  <td className="num font-medium"><Money cents={i.outstandingCents} /></td>
                  <td><StatusBadge status={i.status} overdue={i.overdue} /></td>
                  <td className="text-right">
                    {i.outstandingCents > 0 && <Link className="link text-sm" href={`/financeiro/contas-a-pagar/${p.id}/pagar?parcela=${i.id}`}>Registrar pagamento</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Section>

      <Section title="Pagamentos">
        {p.payments.length === 0 ? (
          <p className="card p-4 text-sm text-stone-600">Nenhum pagamento registrado.</p>
        ) : (
          <TableWrap>
            <table className="table">
              <thead><tr><th>Data</th><th>Parcela</th><th>Forma</th><th>Classificação</th><th className="num">Valor</th><th><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>
                {p.payments.map((pay) => (
                  <tr key={pay.id} className={pay.voidedAt ? "text-stone-400 line-through" : ""}>
                    <td><DateBR iso={pay.paidDate} /></td>
                    <td>{pay.installmentNumber}</td>
                    <td>{PAYMENT_METHOD_LABELS[pay.method]}</td>
                    <td>{pay.expenseTypeLabel} · {pay.categoryName}{pay.categoryArchived ? " (arquivada)" : ""}</td>
                    <td className="num"><Money cents={pay.amountCents} /></td>
                    <td className="text-right no-underline">
                      <Link className="link text-sm" href={`/financeiro/contas-a-pagar/pagamentos/${pay.id}`}>
                        {pay.voidedAt ? "Estornado · histórico" : pay.revisionCount > 1 ? "Corrigir · histórico" : "Corrigir"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Section>

      {(p.defaultExpenseTypeLabel || p.defaultCategoryName || p.notes) && (
        <Section title="Outras informações">
          <div className="card space-y-1 p-4 text-sm">
            {(p.defaultExpenseTypeLabel || p.defaultCategoryName) && (
              <p><span className="text-stone-500">Classificação padrão:</span> {[p.defaultExpenseTypeLabel, p.defaultCategoryName].filter(Boolean).join(" · ")}</p>
            )}
            {p.notes && <p className="whitespace-pre-line"><span className="text-stone-500">Observações:</span> {p.notes}</p>}
          </div>
        </Section>
      )}
    </>
  );
}
