import Link from "next/link";
import { getDb } from "@/db/client";
import { DateBR, EmptyState, Money, PageHeader, TableWrap } from "@/components/ui";
import { formatDateBR, formatMonthBR, todayISO } from "@/lib/dates";
import { birthdaysInMonth, listCustomers, whatsappUrl } from "@/modules/clientes/customers";

export const metadata = { title: "Clientes" };

export default async function ClientesPage({ searchParams }: { searchParams: Promise<{ q?: string; arquivados?: string }> }) {
  const sp = await searchParams;
  const q = sp.q?.trim() || null;
  const includeArchived = sp.arquivados === "1";
  const db = getDb();
  const rows = listCustomers(db, { q, includeArchived });
  const today = todayISO();
  const birthdays = birthdaysInMonth(db, today.slice(5, 7));
  return (
    <>
      <PageHeader
        title="Clientes"
        actions={
          <>
            <Link href="/clientes/pedidos/novo" className="btn btn-secondary">+ Novo pedido</Link>
            <Link href="/clientes/novo" className="btn btn-primary">+ Novo cliente</Link>
          </>
        }
      />

      {birthdays.length > 0 && (
        <section className="card mb-4 p-4" aria-label="Aniversariantes do mês">
          <h2 className="mb-2 text-sm font-display text-xl font-semibold text-ink-900">
            Aniversariantes de <span className="capitalize">{formatMonthBR(today.slice(0, 7)).split("/")[0]}</span>
          </h2>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {birthdays.map((b) => (
              <li key={b.id}>
                <span className="tabular-nums text-stone-500">{formatDateBR(b.birthDate).slice(0, 5)}</span>{" "}
                <Link href={`/clientes/${b.id}`} className="link">{b.name}</Link>
                {b.birthDate!.slice(5) === today.slice(5) && <span className="badge ml-1 bg-amber-100 text-amber-900">hoje</span>}
                {b.phone && <> · <a className="link" href={whatsappUrl(b.phone)} target="_blank" rel="noreferrer">WhatsApp</a></>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <form method="get" className="card mb-4 flex flex-wrap items-end gap-3 p-3" role="search">
        <div className="min-w-56 flex-1">
          <label htmlFor="q" className="label text-xs">Buscar</label>
          <input id="q" name="q" type="search" defaultValue={sp.q ?? ""} className="input py-1.5" placeholder="Nome, telefone, e-mail, empresa ou Instagram" />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="arquivados" value="1" defaultChecked={includeArchived} className="h-4 w-4" /> Mostrar arquivados
        </label>
        <button className="btn btn-secondary">Buscar</button>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          title={q ? "Nenhum cliente encontrado." : "Nenhum cliente cadastrado ainda."}
          description={q ? undefined : "Cadastre seus clientes para acompanhar o que cada um já comprou, o que está comprando e o que gostaria de comprar."}
          action={<Link href="/clientes/novo" className="btn btn-primary">Cadastrar primeiro cliente</Link>}
        />
      ) : (
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th>Cliente</th><th>Contato</th><th className="num">Produtos comprados</th><th className="num">Em andamento</th>
                <th className="num">Desejos</th><th className="num">Total gasto</th><th>Última compra</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/clientes/${r.id}`} className="link font-medium">{r.name}</Link>
                    {r.archivedAt && <span className="badge ml-2 bg-stone-100 text-stone-600">arquivado</span>}
                    {r.company && <div className="text-xs text-stone-500">{r.company}</div>}
                  </td>
                  <td className="text-stone-600">{[r.phone, r.instagram && `@${r.instagram}`].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="num">{r.purchasedItems || "—"}</td>
                  <td className="num">{r.inProgressItems || "—"}</td>
                  <td className="num">{r.wishedItems ? <span className="badge bg-amber-100 text-amber-900">{r.wishedItems}</span> : "—"}</td>
                  <td className="num"><Money cents={r.spentCents} /></td>
                  <td><DateBR iso={r.lastPurchaseDate} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
