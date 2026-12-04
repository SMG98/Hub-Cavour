import Link from "next/link";
import { notFound } from "next/navigation";
import { archiveCustomerAction } from "@/actions/clientes";
import { ConfirmAction } from "@/components/form";
import { OrdersTable } from "@/components/orders-table";
import { DateBR, Money, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { getDb } from "@/db/client";
import { PRODUCT_TYPES, type OrderStatus } from "@/db/schema";
import { todayISO } from "@/lib/dates";
import { PRODUCT_TYPE_PLURAL } from "@/lib/labels";
import { ageOn, getCustomer, productCountsForCustomer, whatsappUrl } from "@/modules/clientes/customers";
import { listOrders } from "@/modules/clientes/orders";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const c = getCustomer(getDb(), Number((await params).id));
  return { title: c?.name ?? "Cliente" };
}

const SECTIONS: { status: OrderStatus; title: string; empty: string }[] = [
  { status: "em_andamento", title: "Está comprando", empty: "Nenhum pedido em andamento." },
  { status: "entregue", title: "Já comprou", empty: "Nenhuma compra registrada." },
  { status: "desejado", title: "Gostaria de comprar", empty: "Nenhum desejo registrado." },
];

export default async function ClientePage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const db = getDb();
  const c = getCustomer(db, id);
  if (!c) notFound();
  const today = todayISO();
  const orders = listOrders(db, { customerId: id });
  const counts = productCountsForCustomer(db, id);
  const bought = orders.filter((o) => o.status !== "desejado");
  const spent = bought.reduce((s, o) => s + o.totalCents, 0);
  const sum = (s: OrderStatus) => PRODUCT_TYPES.reduce((n, p) => n + counts[s][p], 0);
  const newOrder = (status?: OrderStatus) => `/clientes/pedidos/novo?cliente=${c.id}${status ? `&situacao=${status}` : ""}`;

  const info: [string, React.ReactNode][] = [];
  if (c.birthDate) info.push(["Nascimento", <><DateBR iso={c.birthDate} /> <span className="text-stone-500">({ageOn(c.birthDate, today)} anos)</span></>]);
  if (c.company) info.push(["Empresa", c.company]);
  if (c.email) info.push(["E-mail", <a key="e" className="link" href={`mailto:${c.email}`}>{c.email}</a>]);
  if (c.instagram) info.push(["Instagram", <a key="i" className="link" href={`https://instagram.com/${c.instagram}`} target="_blank" rel="noreferrer">@{c.instagram}</a>]);
  if (c.address) info.push(["Endereço", <span key="a" className="whitespace-pre-line">{c.address}</span>]);

  return (
    <>
      <PageHeader
        title={c.name}
        back={{ href: "/clientes", label: "Clientes" }}
        description={
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {c.archivedAt && <span className="badge bg-stone-100 text-stone-600">arquivado</span>}
            {c.phone && <a className="link" href={whatsappUrl(c.phone)} target="_blank" rel="noreferrer">{c.phone}</a>}
            <span>Cliente desde <DateBR iso={c.createdAt.slice(0, 10)} /></span>
          </span>
        }
        actions={
          <>
            {!c.archivedAt && <Link href={newOrder()} className="btn btn-primary">+ Novo pedido</Link>}
            <Link href={`/clientes/${c.id}/editar`} className="btn btn-secondary">Editar</Link>
            <ConfirmAction
              action={archiveCustomerAction}
              fields={{ id: c.id, archived: c.archivedAt ? "0" : "1" }}
              label={c.archivedAt ? "Reativar" : "Arquivar"}
              confirmLabel={c.archivedAt ? undefined : "Confirmar arquivamento"}
            />
          </>
        }
      />

      {(info.length > 0 || c.notes) && (
        <div className="card mb-6 grid gap-4 p-4 text-sm sm:grid-cols-2">
          {info.length > 0 && (
            <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2">
              {info.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-stone-500">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {c.notes && (
            <div>
              <div className="mb-1 text-stone-500">Observações</div>
              <p className="whitespace-pre-line text-stone-700">{c.notes}</p>
            </div>
          )}
        </div>
      )}

      <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total gasto" value={<Money cents={spent} />} hint="Compras e pedidos em andamento" />
        <Stat label="Pedidos" value={bought.length} hint={`${sum("entregue")} produto(s) comprado(s)`} />
        <Stat label="Em andamento" value={sum("em_andamento")} hint="produto(s)" />
        <Stat label="Desejos" tone={sum("desejado") ? "warning" : "default"} value={sum("desejado")} hint="produto(s) sem estoque" />
      </div>

      <Section title="Produtos por tipo">
        <TableWrap>
          <table className="table" aria-label="Produtos por tipo">
            <thead>
              <tr><th>Produto</th><th className="num">Comprados</th><th className="num">Em andamento</th><th className="num">Desejados</th></tr>
            </thead>
            <tbody>
              {PRODUCT_TYPES.map((p) => (
                <tr key={p}>
                  <td>{PRODUCT_TYPE_PLURAL[p]}</td>
                  <td className="num">{counts.entregue[p] || "—"}</td>
                  <td className="num">{counts.em_andamento[p] || "—"}</td>
                  <td className="num">{counts.desejado[p] || "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <td className="px-3 py-2">Total</td>
                <td className="num px-3 py-2">{sum("entregue")}</td>
                <td className="num px-3 py-2">{sum("em_andamento")}</td>
                <td className="num px-3 py-2">{sum("desejado")}</td>
              </tr>
            </tfoot>
          </table>
        </TableWrap>
      </Section>

      {SECTIONS.map((s) => {
        const list = orders.filter((o) => o.status === s.status);
        return (
          <Section
            key={s.status}
            title={s.title}
            actions={!c.archivedAt && <Link href={newOrder(s.status)} className="btn btn-secondary btn-sm">+ Adicionar</Link>}
          >
            {list.length ? <OrdersTable orders={list} showStatus={false} /> : <p className="card p-4 text-sm text-stone-600">{s.empty}</p>}
          </Section>
        );
      })}

    </>
  );
}
