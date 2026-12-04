import Link from "next/link";
import { getDb } from "@/db/client";
import { DateBR, EmptyState, Money, PageHeader, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { isValidISODate, todayISO } from "@/lib/dates";
import { listPayables, type PayableFilters } from "@/modules/contas-a-pagar/payables";
import { listAllSuppliersForFilter } from "@/modules/fornecedores/suppliers";

export const metadata = { title: "Contas a pagar" };

const STATUS_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "em_aberto", label: "Em aberto" },
  { value: "vencido", label: "Vencido" },
  { value: "a_pagar", label: "A pagar" },
  { value: "parcial", label: "Parcialmente pago" },
  { value: "pago", label: "Pago" },
];

type SP = { fornecedor?: string; status?: string; vencDe?: string; vencAte?: string };

export default async function ContasAPagarPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const db = getDb();
  const today = todayISO();
  const filters: PayableFilters = {
    supplierId: Number(sp.fornecedor) || null,
    status: STATUS_OPTIONS.some((o) => o.value && o.value === sp.status) ? (sp.status as PayableFilters["status"]) : null,
    dueFrom: isValidISODate(sp.vencDe) ? sp.vencDe : null,
    dueTo: isValidISODate(sp.vencAte) ? sp.vencAte : null,
  };
  const rows = listPayables(db, filters, today);
  const suppliers = listAllSuppliersForFilter(db);
  const hasFilters = Object.values(filters).some(Boolean);
  const sum = (fn: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + fn(r), 0);

  // Totais por fornecedor (no recorte filtrado)
  const bySupplier = new Map<number, { id: number; name: string; total: number; paid: number; balance: number; overdue: number }>();
  for (const r of rows) {
    const cur = bySupplier.get(r.supplierId) ?? { id: r.supplierId, name: r.supplierName, total: 0, paid: 0, balance: 0, overdue: 0 };
    cur.total += r.totalCents;
    cur.paid += r.paidCents;
    cur.balance += r.balanceCents;
    cur.overdue += r.overdueCents;
    bySupplier.set(r.supplierId, cur);
  }

  return (
    <>
      <PageHeader title="Contas a pagar" actions={<Link href="/financeiro/contas-a-pagar/nova" className="btn btn-primary">+ Nova conta a pagar</Link>} />

      <form method="get" className="card mb-4 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end" aria-label="Filtros">
        <div>
          <label className="label text-xs" htmlFor="f-sup">Fornecedor</label>
          <select id="f-sup" name="fornecedor" defaultValue={sp.fornecedor ?? ""} className="input py-1.5">
            <option value="">Todos</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.archivedAt ? " (arquivado)" : ""}</option>)}
          </select>
        </div>
        <div>
          <label className="label text-xs" htmlFor="f-st">Status</label>
          <select id="f-st" name="status" defaultValue={sp.status ?? ""} className="input py-1.5">
            {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label text-xs" htmlFor="f-vd">Vencimento de</label>
          <input id="f-vd" type="date" name="vencDe" defaultValue={sp.vencDe ?? ""} className="input py-1.5" />
        </div>
        <div>
          <label className="label text-xs" htmlFor="f-va">Vencimento até</label>
          <input id="f-va" type="date" name="vencAte" defaultValue={sp.vencAte ?? ""} className="input py-1.5" />
        </div>
        <div className="flex gap-2">
          <button className="btn btn-secondary">Filtrar</button>
          {hasFilters && <Link href="/financeiro/contas-a-pagar" className="btn btn-ghost">Limpar</Link>}
        </div>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          title={hasFilters ? "Nenhuma conta com esses filtros." : "Nenhuma conta a pagar registrada."}
          description={hasFilters ? undefined : "Registre pedidos e dívidas com fornecedores, com as parcelas e vencimentos combinados."}
          action={<Link href="/financeiro/contas-a-pagar/nova" className="btn btn-primary">Lançar primeira conta a pagar</Link>}
        />
      ) : (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-4">
            <Stat label="Total dos pedidos" value={<Money cents={sum((r) => r.totalCents)} />} />
            <Stat label="Pago" value={<Money cents={sum((r) => r.paidCents)} />} />
            <Stat label="Saldo a pagar" value={<Money cents={sum((r) => r.balanceCents)} />} />
            <Stat label="Vencido" tone={sum((r) => r.overdueCents) ? "negative" : "default"} value={<Money cents={sum((r) => r.overdueCents)} />} />
          </div>
          <TableWrap>
            <table className="table">
              <thead>
                <tr><th>Fornecedor</th><th>Data do pedido</th><th>Itens</th><th className="num">Total</th><th className="num">Pago</th><th className="num">Saldo</th><th>Próx. venc.</th><th>Status</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><Link className="link font-medium" href={`/fornecedores/${r.supplierId}`}>{r.supplierName}</Link></td>
                    <td><Link className="link" href={`/financeiro/contas-a-pagar/${r.id}`}><DateBR iso={r.orderDate} /></Link>{r.reference && <div className="text-xs text-stone-500">{r.reference}</div>}</td>
                    <td className="max-w-xs"><Link href={`/financeiro/contas-a-pagar/${r.id}`} className="line-clamp-2 hover:underline">{r.itemSummary}</Link></td>
                    <td className="num"><Money cents={r.totalCents} /></td>
                    <td className="num"><Money cents={r.paidCents} /></td>
                    <td className="num font-medium"><Money cents={r.balanceCents} /></td>
                    <td><DateBR iso={r.nextDueDate} /></td>
                    <td><StatusBadge status={r.status} overdue={r.overdue} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>

          {bySupplier.size > 1 && (
            <section className="mt-8">
              <h2 className="mb-3 font-display text-2xl font-semibold text-ink-900">Totais por fornecedor</h2>
              <TableWrap>
                <table className="table">
                  <thead><tr><th>Fornecedor</th><th className="num">Total</th><th className="num">Pago</th><th className="num">Saldo</th><th className="num">Vencido</th></tr></thead>
                  <tbody>
                    {[...bySupplier.values()].sort((a, b) => b.balance - a.balance).map((s) => (
                      <tr key={s.id}>
                        <td><Link className="link" href={`/financeiro/contas-a-pagar?fornecedor=${s.id}`}>{s.name}</Link></td>
                        <td className="num"><Money cents={s.total} /></td>
                        <td className="num"><Money cents={s.paid} /></td>
                        <td className="num"><Money cents={s.balance} /></td>
                        <td className="num">{s.overdue ? <Money cents={s.overdue} className="text-red-700" /> : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            </section>
          )}
        </>
      )}
    </>
  );
}
