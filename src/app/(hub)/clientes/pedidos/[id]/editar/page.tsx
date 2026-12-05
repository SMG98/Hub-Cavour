import { notFound } from "next/navigation";
import { updateOrderAction } from "@/actions/clientes";
import { OrderForm } from "@/components/order-form";
import { PageHeader } from "@/components/ui";
import { getDb } from "@/db/client";
import { centsToInput } from "@/lib/money";
import { listActiveCustomers } from "@/modules/clientes/customers";
import { getOrder } from "@/modules/clientes/orders";
import { catalogOptions } from "@/modules/produtos/products";

export const metadata = { title: "Editar pedido" };

export default async function EditarPedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const o = getOrder(db, Number((await params).id));
  if (!o) notFound();
  const customers = listActiveCustomers(db);
  // Cliente arquivado continua escolhível no próprio pedido.
  if (!customers.some((c) => c.id === o.customerId)) customers.unshift({ id: o.customerId, name: `${o.customerName} (arquivado)` });
  return (
    <div className="max-w-5xl">
      <PageHeader title="Editar pedido" back={{ href: `/clientes/pedidos/${o.id}`, label: "Pedido" }} />
      <OrderForm
        action={updateOrderAction}
        customers={customers}
        catalog={catalogOptions(db, o.items.map((i) => i.variantId).filter((v): v is number => v != null))}
        isEdit
        initial={{
          id: o.id,
          customerId: String(o.customerId),
          orderDate: o.orderDate,
          status: o.status,
          channel: o.channel ?? "",
          notes: o.notes ?? "",
          items: o.items.map((i) => ({
            variantId: i.variantId ? String(i.variantId) : "",
            productType: i.productType,
            description: i.description ?? "",
            quantity: String(i.quantity),
            unitPrice: i.unitPriceCents == null ? "" : centsToInput(i.unitPriceCents),
          })),
        }}
      />
    </div>
  );
}
