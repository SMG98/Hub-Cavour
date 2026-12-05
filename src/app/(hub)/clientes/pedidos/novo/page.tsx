import { createOrderAction } from "@/actions/clientes";
import { OrderForm } from "@/components/order-form";
import { PageHeader } from "@/components/ui";
import { getDb } from "@/db/client";
import { ORDER_STATUSES, type OrderStatus } from "@/db/schema";
import { todayISO } from "@/lib/dates";
import { listActiveCustomers } from "@/modules/clientes/customers";
import { catalogOptions } from "@/modules/produtos/products";

export const metadata = { title: "Novo pedido" };

export default async function NovoPedidoPage({ searchParams }: { searchParams: Promise<{ cliente?: string; situacao?: string }> }) {
  const sp = await searchParams;
  const customers = listActiveCustomers(getDb());
  const customerId = customers.some((c) => String(c.id) === sp.cliente) ? sp.cliente! : "";
  const status = ORDER_STATUSES.includes(sp.situacao as OrderStatus) ? sp.situacao! : "entregue";
  const back = customerId ? { href: `/clientes/${customerId}`, label: customers.find((c) => String(c.id) === customerId)!.name } : { href: "/clientes/pedidos", label: "Pedidos" };
  return (
    <div className="max-w-5xl">
      <PageHeader title="Novo pedido" back={back} />
      <OrderForm
        action={createOrderAction}
        customers={customers}
        catalog={catalogOptions(getDb())}
        initial={{ customerId, orderDate: todayISO(), status, channel: "", notes: "", items: [] }}
      />
    </div>
  );
}
