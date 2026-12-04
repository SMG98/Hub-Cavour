import Link from "next/link";
import { OrdersTable } from "@/components/orders-table";
import { EmptyState, Money, PageHeader } from "@/components/ui";
import { getDb } from "@/db/client";
import { ORDER_STATUSES, type OrderStatus } from "@/db/schema";
import { ORDER_STATUS_LABELS } from "@/lib/labels";
import { listOrders } from "@/modules/clientes/orders";

export const metadata = { title: "Pedidos de clientes" };

export default async function PedidosPage({ searchParams }: { searchParams: Promise<{ situacao?: string }> }) {
  const sp = await searchParams;
  const status = ORDER_STATUSES.includes(sp.situacao as OrderStatus) ? (sp.situacao as OrderStatus) : undefined;
  const orders = listOrders(getDb(), { status });
  const total = orders.filter((o) => o.status !== "desejado").reduce((s, o) => s + o.totalCents, 0);
  const filters: { value?: OrderStatus; label: string }[] = [{ label: "Todos" }, ...ORDER_STATUSES.map((s) => ({ value: s, label: ORDER_STATUS_LABELS[s] }))];
  return (
    <>
      <PageHeader
        title="Pedidos"
        description="Tudo o que seus clientes compraram, estão comprando ou gostariam de comprar."
        actions={<Link href="/clientes/pedidos/novo" className="btn btn-primary">+ Novo pedido</Link>}
      />
      <nav aria-label="Filtrar por situação" className="mb-4 flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link
            key={f.label}
            href={f.value ? `/clientes/pedidos?situacao=${f.value}` : "/clientes/pedidos"}
            aria-current={status === f.value ? "page" : undefined}
            className={`btn btn-sm ${status === f.value ? "btn-primary" : "btn-secondary"}`}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {orders.length === 0 ? (
        <EmptyState
          title="Nenhum pedido aqui."
          action={<Link href="/clientes/pedidos/novo" className="btn btn-primary">Lançar pedido</Link>}
        />
      ) : (
        <>
          <OrdersTable orders={orders} showCustomer />
          {status !== "desejado" && (
            <p className="mt-3 text-right text-sm text-stone-600">
              Total vendido (sem desejos): <Money cents={total} className="font-semibold text-stone-900" />
            </p>
          )}
        </>
      )}
    </>
  );
}
