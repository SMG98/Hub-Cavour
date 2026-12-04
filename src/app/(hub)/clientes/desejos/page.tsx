import Link from "next/link";
import { DateBR, EmptyState, PageHeader, TableWrap } from "@/components/ui";
import { getDb } from "@/db/client";
import { PRODUCT_TYPES } from "@/db/schema";
import { PRODUCT_TYPE_PLURAL } from "@/lib/labels";
import { whatsappUrl } from "@/modules/clientes/customers";
import { listOrders } from "@/modules/clientes/orders";

export const metadata = { title: "Lista de desejos" };

/** Desejos de todos os clientes agrupados por produto: ajuda a decidir o que repor e quem avisar. */
export default async function DesejosPage() {
  const db = getDb();
  const orders = listOrders(db, { status: "desejado" });
  const phones = new Map(
    (db.$client.prepare("SELECT id, phone FROM customers").all() as { id: number; phone: string | null }[]).map((r) => [r.id, r.phone]),
  );
  const groups = PRODUCT_TYPES.map((p) => ({
    type: p,
    rows: orders.flatMap((o) => o.items.filter((i) => i.productType === p).map((i) => ({ order: o, item: i }))),
  })).filter((g) => g.rows.length);

  return (
    <>
      <PageHeader
        title="Lista de desejos"
        description="O que os clientes pediram e não havia em estoque. Quando chegar, avise pelo WhatsApp e mude o pedido para “em andamento”."
        actions={<Link href="/clientes/pedidos/novo?situacao=desejado" className="btn btn-primary">+ Novo desejo</Link>}
      />
      {groups.length === 0 ? (
        <EmptyState title="Nenhum desejo registrado." description="Ao lançar um pedido, escolha a situação “Desejado (sem estoque)”." />
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.type}>
              <h2 className="mb-2 font-display text-2xl font-semibold text-ink-900">
                {PRODUCT_TYPE_PLURAL[g.type]} <span className="text-sm font-normal text-stone-500">({g.rows.reduce((n, r) => n + r.item.quantity, 0)})</span>
              </h2>
              <TableWrap>
                <table className="table">
                  <thead><tr><th>Desde</th><th>Cliente</th><th>Modelo, cor, tamanho</th><th className="num">Qtd.</th><th>Contato</th></tr></thead>
                  <tbody>
                    {g.rows.map(({ order, item }) => {
                      const phone = phones.get(order.customerId);
                      return (
                        <tr key={item.id}>
                          <td><Link className="link" href={`/clientes/pedidos/${order.id}`}><DateBR iso={order.orderDate} /></Link></td>
                          <td><Link className="link" href={`/clientes/${order.customerId}`}>{order.customerName}</Link></td>
                          <td>{item.description ?? "—"}</td>
                          <td className="num">{item.quantity}</td>
                          <td>{phone ? <a className="link" href={whatsappUrl(phone)} target="_blank" rel="noreferrer">WhatsApp</a> : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableWrap>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
