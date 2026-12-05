import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteOrderAction, setOrderStatusAction } from "@/actions/clientes";
import { ConfirmAction } from "@/components/form";
import { DateBR, Money, OrderStatusBadge, PageHeader, TableWrap } from "@/components/ui";
import { getDb } from "@/db/client";
import { ORDER_STATUS_LABELS, PRODUCT_TYPE_LABELS, SALES_CHANNEL_LABELS } from "@/lib/labels";
import { getOrder } from "@/modules/clientes/orders";

export const metadata = { title: "Pedido" };

export default async function PedidoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ salvo?: string }> }) {
  const o = getOrder(getDb(), Number((await params).id));
  if (!o) notFound();
  const sp = await searchParams;
  const next = o.status === "desejado" ? "em_andamento" : o.status === "em_andamento" ? "entregue" : null;
  const nextLabel = next === "em_andamento" ? "Chegou no estoque: marcar como em andamento" : "Marcar como comprado (entregue)";
  return (
    <div className="max-w-4xl">
      <PageHeader
        title={`Pedido de ${o.customerName}`}
        back={{ href: `/clientes/${o.customerId}`, label: o.customerName }}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <DateBR iso={o.orderDate} />
            <OrderStatusBadge status={o.status} />
            {o.channel && <span>Canal: {SALES_CHANNEL_LABELS[o.channel]}</span>}
          </span>
        }
        actions={
          <>
            <Link href={`/clientes/pedidos/${o.id}/editar`} className="btn btn-secondary">Editar</Link>
            <ConfirmAction action={deleteOrderAction} fields={{ id: o.id }} label="Excluir" confirmLabel="Confirmar exclusão" variant="danger" />
          </>
        }
      />
      {sp.salvo === "1" && <div role="status" className="alert-ok mb-4">Pedido salvo.</div>}
      {next && (
        <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <span>Situação atual: <strong>{ORDER_STATUS_LABELS[o.status]}</strong></span>
          <ConfirmAction action={setOrderStatusAction} fields={{ id: o.id, status: next }} label={nextLabel} />
        </div>
      )}
      <TableWrap>
        <table className="table">
          <thead><tr><th>Produto</th><th>Modelo, cor, tamanho</th><th className="num">Qtd.</th><th className="num">Preço unitário</th><th className="num">Total</th></tr></thead>
          <tbody>
            {o.items.map((i) => (
              <tr key={i.id}>
                <td>{PRODUCT_TYPE_LABELS[i.productType]}</td>
                <td>
                  {i.productId ? <Link className="link" href={`/produtos/${i.productId}`}>{i.description ?? "Ver produto"}</Link> : (i.description ?? "—")}
                </td>
                <td className="num">{i.quantity}</td>
                <td className="num">{i.unitPriceCents == null ? "—" : <Money cents={i.unitPriceCents} />}</td>
                <td className="num">{i.unitPriceCents == null ? "—" : <Money cents={i.totalCents} />}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td colSpan={4} className="px-3 py-2">Total</td>
              <td className="num px-3 py-2"><Money cents={o.totalCents} /></td>
            </tr>
          </tfoot>
        </table>
      </TableWrap>
      {o.notes && <p className="card mt-4 p-4 text-sm whitespace-pre-line text-stone-700">{o.notes}</p>}
    </div>
  );
}
