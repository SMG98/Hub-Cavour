import Link from "next/link";
import { stockMovementAction } from "@/actions/produtos";
import { StockMovementForm } from "@/components/stock-movement-form";
import { DateBR, EmptyState, Money, PageHeader, Section, StockBadge, TableWrap } from "@/components/ui";
import { getDb } from "@/db/client";
import { PRODUCT_TYPES, type ProductType } from "@/db/schema";
import { todayISO } from "@/lib/dates";
import { PRODUCT_TYPE_LABELS, STOCK_MOVEMENT_LABELS } from "@/lib/labels";
import { variantLabel } from "@/modules/produtos/products";
import { listMovements, listStock } from "@/modules/produtos/stock";

export const metadata = { title: "Estoque" };

export default async function EstoquePage({ searchParams }: { searchParams: Promise<{ q?: string; categoria?: string; nivel?: string }> }) {
  const sp = await searchParams;
  const db = getDb();
  const category = PRODUCT_TYPES.includes(sp.categoria as ProductType) ? (sp.categoria as ProductType) : null;
  const level = sp.nivel === "baixo" || sp.nivel === "zerado" ? sp.nivel : null;
  const q = sp.q?.trim() || null;
  const rows = listStock(db, { q, category, level });
  const all = listStock(db);
  const movements = listMovements(db, { limit: 15 });
  const pieces = rows.reduce((s, r) => s + Math.max(r.stock, 0), 0);

  return (
    <>
      <PageHeader
        title="Estoque"
        description="Todas as variações ativas, com saldo, o que está acabando e quem está esperando."
        actions={<Link href="/produtos/novo" className="btn btn-secondary">+ Novo produto</Link>}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0">
          <form method="get" className="card mb-4 flex flex-wrap items-end gap-3 p-3" role="search">
            <div className="min-w-48 flex-1">
              <label htmlFor="q" className="label text-xs">Buscar</label>
              <input id="q" name="q" type="search" defaultValue={sp.q ?? ""} className="input py-1.5" placeholder="Produto, cor, tamanho ou código" />
            </div>
            <div>
              <label htmlFor="categoria" className="label text-xs">Categoria</label>
              <select id="categoria" name="categoria" defaultValue={category ?? ""} className="input py-1.5">
                <option value="">Todas</option>
                {PRODUCT_TYPES.map((c) => <option key={c} value={c}>{PRODUCT_TYPE_LABELS[c]}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="nivel" className="label text-xs">Situação</label>
              <select id="nivel" name="nivel" defaultValue={level ?? ""} className="input py-1.5">
                <option value="">Tudo</option>
                <option value="baixo">Baixo ou esgotado</option>
                <option value="zerado">Só esgotados</option>
              </select>
            </div>
            <button className="btn btn-secondary">Filtrar</button>
          </form>

          {rows.length === 0 ? (
            <EmptyState
              title={all.length ? "Nada encontrado com esses filtros." : "Nenhum produto no estoque ainda."}
              description={all.length ? undefined : "Cadastre um produto com suas cores e tamanhos para acompanhar o estoque aqui."}
              action={all.length ? <Link href="/produtos/estoque" className="btn btn-secondary">Limpar filtros</Link> : <Link href="/produtos/novo" className="btn btn-primary">Cadastrar produto</Link>}
            />
          ) : (
            <TableWrap>
              <table className="table" aria-label="Estoque por variação">
                <thead>
                  <tr><th>Produto</th><th>Variação</th><th>Código</th><th className="num">Desejos</th><th className="num">Estoque</th><th className="num">Valor (custo)</th></tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.variantId}>
                      <td>
                        <Link className="link" href={`/produtos/${r.productId}`}>{r.productName}</Link>
                        <div className="text-xs text-stone-500">{PRODUCT_TYPE_LABELS[r.category]}</div>
                      </td>
                      <td>{variantLabel(r)}</td>
                      <td className="font-mono text-xs text-stone-500">{r.sku ?? "—"}</td>
                      <td className="num">{r.wishedQty ? <span className="badge bg-amber-100 text-amber-900">{r.wishedQty}</span> : "—"}</td>
                      <td className="num"><StockBadge stock={r.stock} threshold={r.lowStockThreshold} /></td>
                      <td className="num">{r.costCents == null ? "—" : <Money cents={Math.max(r.stock, 0) * r.costCents} />}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-semibold">
                    <td className="px-4 py-2.5" colSpan={4}>{rows.length} variação(ões)</td>
                    <td className="num px-4 py-2.5">{pieces} peça(s)</td>
                    <td className="num px-4 py-2.5"><Money cents={rows.reduce((s, r) => s + Math.max(r.stock, 0) * (r.costCents ?? 0), 0)} /></td>
                  </tr>
                </tfoot>
              </table>
            </TableWrap>
          )}
        </div>

        <aside className="space-y-6">
          <div className="card p-5">
            <h2 className="mb-3 font-display text-xl font-semibold text-ink-900">Movimentar estoque</h2>
            {all.length ? (
              <StockMovementForm
                action={stockMovementAction}
                today={todayISO()}
                variants={all.map((r) => ({ value: String(r.variantId), label: `${r.productName} · ${variantLabel(r)} (${r.stock})` }))}
              />
            ) : (
              <p className="text-sm text-stone-600">Cadastre um produto primeiro.</p>
            )}
          </div>
        </aside>
      </div>

      <Section title="Últimas movimentações">
        {movements.length ? (
          <TableWrap>
            <table className="table">
              <thead><tr><th>Data</th><th>Produto</th><th>Movimento</th><th>Detalhe</th><th className="num">Qtd.</th></tr></thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td><DateBR iso={m.date} /></td>
                    <td><Link className="link" href={`/produtos/${m.productId}`}>{m.productName}</Link> <span className="text-stone-500">· {variantLabel(m)}</span></td>
                    <td>{STOCK_MOVEMENT_LABELS[m.kind]}</td>
                    <td className="text-stone-600">{m.orderId ? <Link className="link" href={`/clientes/pedidos/${m.orderId}`}>Pedido de {m.customerName}</Link> : (m.note ?? "—")}</td>
                    <td className={`num font-medium ${m.quantity < 0 ? "text-red-700" : "text-emerald-700"}`}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : (
          <p className="card p-4 text-sm text-stone-600">Nenhuma movimentação ainda.</p>
        )}
      </Section>
    </>
  );
}
