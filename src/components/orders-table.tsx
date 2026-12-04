import Link from "next/link";
import { DateBR, Money, OrderStatusBadge, TableWrap } from "@/components/ui";
import { PRODUCT_TYPE_LABELS, SALES_CHANNEL_LABELS } from "@/lib/labels";
import { itemSummary, type Order } from "@/modules/clientes/orders";

/** Tabela de pedidos de clientes. `showCustomer` para listas gerais. */
export function OrdersTable({ orders, showCustomer = false, showStatus = true }: { orders: Order[]; showCustomer?: boolean; showStatus?: boolean }) {
  return (
    <TableWrap>
      <table className="table">
        <thead>
          <tr>
            <th>Data</th>
            {showCustomer && <th>Cliente</th>}
            <th>Produtos</th>
            <th>Canal</th>
            {showStatus && <th>Situação</th>}
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <td><Link className="link" href={`/clientes/pedidos/${o.id}`}><DateBR iso={o.orderDate} /></Link></td>
              {showCustomer && <td><Link className="link" href={`/clientes/${o.customerId}`}>{o.customerName}</Link></td>}
              <td className="max-w-md">{itemSummary(o.items, PRODUCT_TYPE_LABELS)}</td>
              <td className="text-stone-600">{o.channel ? SALES_CHANNEL_LABELS[o.channel] : "—"}</td>
              {showStatus && <td><OrderStatusBadge status={o.status} /></td>}
              <td className="num">{o.totalCents ? <Money cents={o.totalCents} /> : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}
