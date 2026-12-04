import Link from "next/link";
import { notFound } from "next/navigation";
import { archiveSupplierAction } from "@/actions/fornecedores";
import { ConfirmAction } from "@/components/form";
import { DateBR, EmptyState, Money, PageHeader, Section, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { getDb } from "@/db/client";
import { todayISO } from "@/lib/dates";
import { PAYMENT_METHOD_LABELS } from "@/lib/labels";
import { listPayables } from "@/modules/contas-a-pagar/payables";
import { listPaymentsForSupplier } from "@/modules/contas-a-pagar/payments";
import { getSupplier, listSuppliers } from "@/modules/fornecedores/suppliers";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const s = getSupplier(getDb(), Number((await params).id));
  return { title: s?.name ?? "Fornecedor" };
}

export default async function FornecedorPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const db = getDb();
  const s = getSupplier(db, id);
  if (!s) notFound();
  const today = todayISO();
  const totals = listSuppliers(db, { includeArchived: true }, today).find((r) => r.id === id)!;
  const orders = listPayables(db, { supplierId: id }, today);
  const payments = listPaymentsForSupplier(db, id).filter((p) => !p.voidedAt);
  const paidTotal = payments.reduce((sum, p) => sum + p.amountCents, 0);

  return (
    <>
      <PageHeader
        title={s.name}
        back={{ href: "/fornecedores", label: "Fornecedores" }}
        description={
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {s.archivedAt && <span className="badge bg-stone-100 text-stone-600">arquivado</span>}
            {s.contactName && <span>Contato: {s.contactName}</span>}
            {s.phone && <a className="link" href={`https://wa.me/${s.phone.replace(/\D/g, "").replace(/^(?!55)/, "55")}`} target="_blank" rel="noreferrer">{s.phone}</a>}
            {s.email && <a className="link" href={`mailto:${s.email}`}>{s.email}</a>}
          </span>
        }
        actions={
          <>
            {!s.archivedAt && <Link href={`/financeiro/contas-a-pagar/nova?fornecedor=${s.id}`} className="btn btn-primary">+ Nova conta a pagar</Link>}
            <Link href={`/fornecedores/${s.id}/editar`} className="btn btn-secondary">Editar</Link>
            <ConfirmAction
              action={archiveSupplierAction}
              fields={{ id: s.id, archived: s.archivedAt ? "0" : "1" }}
              label={s.archivedAt ? "Reativar" : "Arquivar"}
              confirmLabel={s.archivedAt ? undefined : "Confirmar arquivamento"}
            />
          </>
        }
      />
      {s.notes && <p className="card mb-6 p-4 text-sm whitespace-pre-line text-stone-700">{s.notes}</p>}

      <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total em aberto" value={<Money cents={totals.outstandingCents} />} />
        <Stat label="Vencido" tone={totals.overdueCents ? "negative" : "default"} value={<Money cents={totals.overdueCents} />} />
        <Stat label="Próximo vencimento" value={<DateBR iso={totals.nextDueDate} />} />
        <Stat label="Total pago" value={<Money cents={paidTotal} />} />
      </div>

      <Section title="Pedidos e dívidas">
        {orders.length === 0 ? (
          <EmptyState
            title="Nenhum pedido registrado para este fornecedor."
            action={!s.archivedAt && <Link href={`/financeiro/contas-a-pagar/nova?fornecedor=${s.id}`} className="btn btn-primary">Lançar conta a pagar</Link>}
          />
        ) : (
          <TableWrap>
            <table className="table">
              <thead><tr><th>Pedido</th><th>Itens</th><th className="num">Total</th><th className="num">Pago</th><th className="num">Saldo</th><th>Próx. venc.</th><th>Status</th></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td><Link className="link" href={`/financeiro/contas-a-pagar/${o.id}`}><DateBR iso={o.orderDate} />{o.reference ? ` · ${o.reference}` : ""}</Link></td>
                    <td className="max-w-xs truncate">{o.itemSummary}</td>
                    <td className="num"><Money cents={o.totalCents} /></td>
                    <td className="num"><Money cents={o.paidCents} /></td>
                    <td className="num"><Money cents={o.balanceCents} /></td>
                    <td><DateBR iso={o.nextDueDate} /></td>
                    <td><StatusBadge status={o.status} overdue={o.overdue} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Section>

      <Section title="Pagamentos">
        {payments.length === 0 ? (
          <p className="card p-4 text-sm text-stone-600">Nenhum pagamento registrado.</p>
        ) : (
          <TableWrap>
            <table className="table">
              <thead><tr><th>Data</th><th>Pedido / parcela</th><th>Forma</th><th>Classificação</th><th className="num">Valor</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td><Link className="link" href={`/financeiro/contas-a-pagar/pagamentos/${p.id}`}><DateBR iso={p.paidDate} /></Link></td>
                    <td><Link className="link" href={`/financeiro/contas-a-pagar/${p.payableId}`}>Pedido nº {p.payableId}</Link>, parcela {p.installmentNumber}</td>
                    <td>{PAYMENT_METHOD_LABELS[p.method]}</td>
                    <td>{p.expenseTypeLabel} · {p.categoryName}</td>
                    <td className="num"><Money cents={p.amountCents} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Section>
    </>
  );
}
