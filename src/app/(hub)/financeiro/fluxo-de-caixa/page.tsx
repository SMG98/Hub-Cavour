import Link from "next/link";
import { getDb } from "@/db/client";
import { MOVEMENT_KINDS, type MovementKind } from "@/db/schema";
import { PeriodPicker } from "@/components/period-picker";
import { QuickActions } from "@/components/quick-actions";
import { DateBR, EmptyState, Money, PageHeader, TableWrap } from "@/components/ui";
import { formatMonthBR, resolvePeriod } from "@/lib/dates";
import { KIND_LABELS } from "@/lib/labels";
import { listCategories, listExpenseTypes } from "@/modules/financeiro/categories";
import { listMovements } from "@/modules/financeiro/ledger";

export const metadata = { title: "Fluxo de caixa" };

type SP = {
  mes?: string; de?: string; ate?: string; q?: string;
  direcao?: string; tipo?: string; tipoDespesa?: string; categoria?: string;
};

export default async function FluxoDeCaixaPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const period = resolvePeriod(sp);
  const db = getDb();
  const categories = listCategories(db, { includeArchived: true });
  const expenseTypes = listExpenseTypes(db);
  const filters = {
    q: sp.q?.trim() || null,
    direction: sp.direcao === "entrada" || sp.direcao === "saida" ? (sp.direcao as "entrada" | "saida") : null,
    kind: MOVEMENT_KINDS.includes(sp.tipo as MovementKind) ? (sp.tipo as MovementKind) : null,
    expenseTypeId: expenseTypes.some((t) => t.id === sp.tipoDespesa) ? sp.tipoDespesa! : null,
    categoryId: Number(sp.categoria) || null,
  };
  const rows = listMovements(db, { start: period.start, end: period.end, ...filters });
  const inCents = rows.filter((r) => r.kind === "entrada").reduce((s, r) => s + r.amountCents, 0);
  const outCents = rows.filter((r) => r.kind !== "entrada").reduce((s, r) => s + r.amountCents, 0);
  const hasFilters = Object.values(filters).some(Boolean);
  const keep = { q: sp.q, direcao: sp.direcao, tipo: sp.tipo, tipoDespesa: sp.tipoDespesa, categoria: sp.categoria };

  return (
    <>
      <PageHeader title="Fluxo de caixa" actions={<QuickActions />} />
      <PeriodPicker basePath="/financeiro/fluxo-de-caixa" period={period} extra={keep} />

      <form method="get" className="card mb-4 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end" aria-label="Filtros">
        {period.month ? <input type="hidden" name="mes" value={period.month} /> : (<><input type="hidden" name="de" value={period.start} /><input type="hidden" name="ate" value={period.end} /></>)}
        <div className="lg:col-span-2">
          <label className="label text-xs" htmlFor="f-q">Buscar na descrição</label>
          <input id="f-q" name="q" type="search" defaultValue={sp.q ?? ""} className="input py-1.5" placeholder="Descrição ou fornecedor" />
        </div>
        <div>
          <label className="label text-xs" htmlFor="f-dir">Direção</label>
          <select id="f-dir" name="direcao" defaultValue={sp.direcao ?? ""} className="input py-1.5">
            <option value="">Entradas e saídas</option>
            <option value="entrada">Só entradas</option>
            <option value="saida">Só saídas</option>
          </select>
        </div>
        <div>
          <label className="label text-xs" htmlFor="f-tipo">Lançamento</label>
          <select id="f-tipo" name="tipo" defaultValue={sp.tipo ?? ""} className="input py-1.5">
            <option value="">Todos</option>
            {MOVEMENT_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
          </select>
        </div>
        <div>
          <label className="label text-xs" htmlFor="f-td">Tipo de despesa</label>
          <select id="f-td" name="tipoDespesa" defaultValue={sp.tipoDespesa ?? ""} className="input py-1.5">
            <option value="">Todos</option>
            {expenseTypes.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label text-xs" htmlFor="f-cat">Categoria</label>
          <select id="f-cat" name="categoria" defaultValue={sp.categoria ?? ""} className="input py-1.5">
            <option value="">Todas</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.archivedAt ? " (arquivada)" : ""}</option>)}
          </select>
        </div>
        <div className="flex gap-2 lg:col-span-6">
          <button className="btn btn-secondary">Filtrar</button>
          {hasFilters && <Link className="btn btn-ghost" href={period.month ? `/financeiro/fluxo-de-caixa?mes=${period.month}` : `/financeiro/fluxo-de-caixa?de=${period.start}&ate=${period.end}`}>Limpar filtros</Link>}
        </div>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          title={hasFilters ? "Nenhum lançamento com esses filtros." : `Nenhum lançamento em ${period.month ? formatMonthBR(period.month) : "este período"}.`}
          description="Registre entradas, despesas e pró-labore para acompanhar o caixa."
          action={<div className="flex flex-wrap justify-center gap-2"><QuickActions /></div>}
        />
      ) : (
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th>Data</th><th>Descrição</th><th>Tipo</th><th>Categoria</th><th>Fornecedor</th><th className="num">Valor</th><th><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><DateBR iso={r.date} /></td>
                  <td>{r.description}</td>
                  <td className="whitespace-nowrap">{r.kind === "despesa" ? r.expenseTypeLabel : KIND_LABELS[r.kind]}</td>
                  <td>
                    {r.categoryName ?? <span className="text-stone-400">—</span>}
                    {r.categoryArchived ? <span className="badge ml-1 bg-stone-100 text-stone-600">arquivada</span> : null}
                  </td>
                  <td>{r.supplierId ? <Link className="link" href={`/fornecedores/${r.supplierId}`}>{r.supplierName}</Link> : <span className="text-stone-400">—</span>}</td>
                  <td className="num">
                    <Money cents={r.kind === "entrada" ? r.amountCents : -r.amountCents} className={r.kind === "entrada" ? "text-emerald-700" : ""} signed />
                  </td>
                  <td className="text-right whitespace-nowrap">
                    {r.supplierPaymentId ? (
                      <Link className="link text-xs" href={`/financeiro/contas-a-pagar/pagamentos/${r.supplierPaymentId}`}>Ver pagamento</Link>
                    ) : (
                      <Link className="link text-xs" href={`/financeiro/fluxo-de-caixa/${r.id}`}>Editar</Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <td colSpan={5} className="px-3 py-2 text-right">Entradas <Money cents={inCents} className="ml-1 text-emerald-700" /> · Saídas <Money cents={outCents} className="ml-1" /> · Líquido</td>
                <td className="num px-3 py-2"><Money cents={inCents - outCents} signed /></td>
                <td />
              </tr>
            </tfoot>
          </table>
        </TableWrap>
      )}
    </>
  );
}
