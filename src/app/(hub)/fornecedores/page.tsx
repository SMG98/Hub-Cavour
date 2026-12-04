import Link from "next/link";
import { getDb } from "@/db/client";
import { DateBR, EmptyState, Money, PageHeader, TableWrap } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { listSuppliers } from "@/modules/fornecedores/suppliers";

export const metadata = { title: "Fornecedores" };

export default async function FornecedoresPage({ searchParams }: { searchParams: Promise<{ q?: string; arquivados?: string }> }) {
  const sp = await searchParams;
  const q = sp.q?.trim() || null;
  const includeArchived = sp.arquivados === "1";
  const rows = listSuppliers(getDb(), { q, includeArchived }, todayISO());
  const totalOutstanding = rows.reduce((s, r) => s + r.outstandingCents, 0);
  const totalOverdue = rows.reduce((s, r) => s + r.overdueCents, 0);
  return (
    <>
      <PageHeader title="Fornecedores" actions={<Link href="/fornecedores/novo" className="btn btn-primary">+ Novo fornecedor</Link>} />
      <form method="get" className="card mb-4 flex flex-wrap items-end gap-3 p-3" role="search">
        <div className="min-w-56 flex-1">
          <label htmlFor="q" className="label text-xs">Buscar</label>
          <input id="q" name="q" type="search" defaultValue={sp.q ?? ""} className="input py-1.5" placeholder="Nome, contato, telefone ou e-mail" />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="arquivados" value="1" defaultChecked={includeArchived} className="h-4 w-4" /> Mostrar arquivados
        </label>
        <button className="btn btn-secondary">Buscar</button>
      </form>
      {rows.length === 0 ? (
        <EmptyState
          title={q ? "Nenhum fornecedor encontrado." : "Nenhum fornecedor cadastrado ainda."}
          description={q ? undefined : "Cadastre quem fornece couro, formas, caixas, palmilhas e outros insumos para acompanhar pedidos e pagamentos."}
          action={<Link href="/fornecedores/novo" className="btn btn-primary">Cadastrar primeiro fornecedor</Link>}
        />
      ) : (
        <TableWrap>
          <table className="table">
            <thead>
              <tr><th>Fornecedor</th><th>Contato</th><th className="num">Em aberto</th><th className="num">Vencido</th><th>Próximo vencimento</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/fornecedores/${r.id}`} className="link font-medium">{r.name}</Link>
                    {r.archivedAt && <span className="badge ml-2 bg-stone-100 text-stone-600">arquivado</span>}
                  </td>
                  <td className="text-stone-600">{[r.contactName, r.phone].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="num"><Money cents={r.outstandingCents} /></td>
                  <td className="num">{r.overdueCents ? <Money cents={r.overdueCents} className="text-red-700" /> : "—"}</td>
                  <td><DateBR iso={r.nextDueDate} /></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <td colSpan={2} className="px-3 py-2">Total</td>
                <td className="num px-3 py-2"><Money cents={totalOutstanding} /></td>
                <td className="num px-3 py-2"><Money cents={totalOverdue} /></td>
                <td />
              </tr>
            </tfoot>
          </table>
        </TableWrap>
      )}
    </>
  );
}
