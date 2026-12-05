import Link from "next/link";
import { notFound } from "next/navigation";
import { archiveProductAction, deleteProductAction, deleteStockMovementAction, stockMovementAction } from "@/actions/produtos";
import { ConfirmAction } from "@/components/form";
import { PhotoManager } from "@/components/photo-manager";
import { StockMovementForm } from "@/components/stock-movement-form";
import { DateBR, Money, OrderStatusBadge, PageHeader, Percent, Section, Stat, StockBadge, TableWrap } from "@/components/ui";
import { getDb } from "@/db/client";
import { todayISO } from "@/lib/dates";
import { PRODUCT_TYPE_LABELS, STOCK_MOVEMENT_LABELS } from "@/lib/labels";
import { getProduct, marginInfo, productOrders, variantLabel } from "@/modules/produtos/products";
import { listMovements } from "@/modules/produtos/stock";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const p = getProduct(getDb(), Number((await params).id));
  return { title: p?.name ?? "Produto" };
}

export default async function ProdutoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ novo?: string; salvo?: string }> }) {
  const id = Number((await params).id);
  const sp = await searchParams;
  const db = getDb();
  const p = getProduct(db, id);
  if (!p) notFound();
  const m = marginInfo(p.costCents, p.priceCents);
  const lines = productOrders(db, id);
  const sales = lines.filter((l) => l.status !== "desejado");
  const wishes = lines.filter((l) => l.status === "desejado");
  const movements = listMovements(db, { productId: id, limit: 30 });
  const totalStock = p.variants.reduce((s, v) => s + v.stock, 0);
  const soldQty = sales.reduce((s, l) => s + l.quantity, 0);
  const revenue = sales.reduce((s, l) => s + l.totalCents, 0);
  const wishedBy = (variantId: number) => wishes.filter((w) => w.variantId === variantId).reduce((s, w) => s + w.quantity, 0);

  const facts: [string, React.ReactNode][] = [];
  if (p.material) facts.push(["Material", p.material]);
  if (p.supplierName) facts.push(["Fornecedor", <Link key="s" className="link" href={`/fornecedores/${p.supplierId}`}>{p.supplierName}</Link>]);
  facts.push(["Custo", <Money key="c" cents={p.costCents} />]);
  if (m) facts.push(["Lucro por peça", <Money key="l" cents={m.profitCents} />]);
  if (m?.markup) facts.push(["Markup", `${m.markup.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}×`]);
  facts.push(["Aviso de estoque", p.lowStockThreshold ? `${p.lowStockThreshold} peça(s) ou menos` : "Desligado"]);
  facts.push(["Cadastrado em", <DateBR key="d" iso={p.createdAt.slice(0, 10)} />]);

  return (
    <>
      <PageHeader
        title={p.name}
        back={{ href: "/produtos", label: "Produtos" }}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="eyebrow">{PRODUCT_TYPE_LABELS[p.category]}{p.collection ? ` · ${p.collection}` : ""}</span>
            <span className="font-mono text-xs text-stone-500">{p.sku}</span>
            {p.archivedAt && <span className="badge bg-stone-100 text-stone-600">desativado</span>}
          </span>
        }
        actions={
          <>
            <Link href={`/produtos/${p.id}/editar`} className="btn btn-secondary">Editar</Link>
            <ConfirmAction
              action={archiveProductAction}
              fields={{ id: p.id, archived: p.archivedAt ? "0" : "1" }}
              label={p.archivedAt ? "Reativar" : "Desativar"}
              confirmLabel={p.archivedAt ? undefined : "Confirmar: tirar do catálogo"}
            />
            {lines.length === 0 && <ConfirmAction action={deleteProductAction} fields={{ id: p.id }} label="Excluir" confirmLabel="Confirmar exclusão" variant="danger" />}
          </>
        }
      />
      {sp.novo === "1" && <div role="status" className="alert-ok mb-6">Produto cadastrado. Agora adicione as fotos.</div>}
      {sp.salvo === "1" && <div role="status" className="alert-ok mb-6">Alterações salvas.</div>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_1fr]">
        <PhotoManager productId={p.id} productName={p.name} photos={p.photos} />

        <div className="space-y-6">
          <div className="surface-ink px-6 py-6">
            <p className="eyebrow text-silver-400!">Preço de venda</p>
            <p className="mt-2 font-display text-5xl leading-none font-semibold"><Money cents={p.priceCents} /></p>
            <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-white/10 pt-5 [&_.text-red-700]:text-red-300">
              <div>
                <dt className="text-[10px] font-semibold tracking-[0.18em] text-silver-400 uppercase">Margem</dt>
                <dd className="mt-1 text-xl font-semibold"><Percent value={m?.marginPct} /></dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold tracking-[0.18em] text-silver-400 uppercase">Em estoque</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{totalStock}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold tracking-[0.18em] text-silver-400 uppercase">Vendidos</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{soldQty}</dd>
              </div>
            </dl>
          </div>

          <dl className="card grid grid-cols-[9rem_1fr] gap-x-4 gap-y-2.5 p-5 text-sm">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-stone-500">{k}</dt>
                <dd className="text-stone-900">{v}</dd>
              </div>
            ))}
          </dl>
          {p.description && <p className="card p-5 text-sm leading-relaxed whitespace-pre-line text-stone-700">{p.description}</p>}
        </div>
      </div>

      <div className="stagger mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Faturado com este produto" value={<Money cents={revenue} />} hint="Pedidos comprados e em andamento" />
        <Stat label="Peças vendidas" value={soldQty} hint={`em ${new Set(sales.map((s) => s.orderId)).size} pedido(s)`} />
        <Stat label="Estoque a preço de custo" value={<Money cents={p.costCents == null ? null : Math.max(totalStock, 0) * p.costCents} />} />
        <Stat label="Clientes esperando" tone={wishes.length ? "warning" : "default"} value={new Set(wishes.map((w) => w.customerId)).size} hint="na lista de desejos" />
      </div>

      <Section title="Variações e estoque">
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
          <TableWrap>
            <table className="table" aria-label="Variações e estoque">
              <thead>
                <tr><th>Variação</th><th>Código</th><th className="num">Desejos</th><th className="num">Estoque</th></tr>
              </thead>
              <tbody>
                {p.variants.map((v) => (
                  <tr key={v.id}>
                    <td className="font-medium">{variantLabel(v)}</td>
                    <td className="font-mono text-xs text-stone-500">{v.sku ?? "—"}</td>
                    <td className="num">{wishedBy(v.id) ? <span className="badge bg-amber-100 text-amber-900">{wishedBy(v.id)}</span> : "—"}</td>
                    <td className="num"><StockBadge stock={v.stock} threshold={p.lowStockThreshold} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <div className="card p-5">
            <h3 className="mb-3 font-display text-xl font-semibold text-ink-900">Movimentar estoque</h3>
            <StockMovementForm
              action={stockMovementAction}
              today={todayISO()}
              variants={p.variants.map((v) => ({ value: String(v.id), label: `${variantLabel(v)} (estoque ${v.stock})` }))}
            />
            <p className="mt-3 text-xs text-stone-500">Vendas saem sozinhas quando você escolhe este produto num pedido de cliente.</p>
          </div>
        </div>
      </Section>

      {wishes.length > 0 && (
        <Section title="Clientes que querem este produto">
          <TableWrap>
            <table className="table">
              <thead><tr><th>Desde</th><th>Cliente</th><th>Variação</th><th className="num">Qtd.</th><th></th></tr></thead>
              <tbody>
                {wishes.map((w, i) => (
                  <tr key={`${w.orderId}-${i}`}>
                    <td><DateBR iso={w.orderDate} /></td>
                    <td><Link className="link" href={`/clientes/${w.customerId}`}>{w.customerName}</Link></td>
                    <td>{w.variantId ? variantLabel(w) : "—"}</td>
                    <td className="num">{w.quantity}</td>
                    <td className="text-right"><Link className="link" href={`/clientes/pedidos/${w.orderId}`}>Abrir pedido</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Section>
      )}

      <Section title="Vendas">
        {sales.length ? (
          <TableWrap>
            <table className="table">
              <thead><tr><th>Data</th><th>Cliente</th><th>Variação</th><th>Situação</th><th className="num">Qtd.</th><th className="num">Total</th></tr></thead>
              <tbody>
                {sales.map((l, i) => (
                  <tr key={`${l.orderId}-${i}`}>
                    <td><Link className="link" href={`/clientes/pedidos/${l.orderId}`}><DateBR iso={l.orderDate} /></Link></td>
                    <td><Link className="link" href={`/clientes/${l.customerId}`}>{l.customerName}</Link></td>
                    <td>{l.variantId ? variantLabel(l) : "—"}</td>
                    <td><OrderStatusBadge status={l.status} /></td>
                    <td className="num">{l.quantity}</td>
                    <td className="num"><Money cents={l.totalCents} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : (
          <p className="card p-4 text-sm text-stone-600">
            Nenhuma venda ligada a este produto ainda. Ao lançar um pedido em <Link className="link" href="/clientes/pedidos/novo">Clientes</Link>, escolha o produto em “Do catálogo”.
          </p>
        )}
      </Section>

      <Section title="Histórico de estoque">
        {movements.length ? (
          <TableWrap>
            <table className="table">
              <thead><tr><th>Data</th><th>Variação</th><th>Movimento</th><th>Detalhe</th><th className="num">Qtd.</th><th></th></tr></thead>
              <tbody>
                {movements.map((mv) => (
                  <tr key={mv.id}>
                    <td><DateBR iso={mv.date} /></td>
                    <td>{variantLabel(mv)}</td>
                    <td>{STOCK_MOVEMENT_LABELS[mv.kind]}</td>
                    <td className="text-stone-600">
                      {mv.orderId ? <Link className="link" href={`/clientes/pedidos/${mv.orderId}`}>Pedido de {mv.customerName}</Link> : (mv.note ?? "—")}
                    </td>
                    <td className={`num font-medium ${mv.quantity < 0 ? "text-red-700" : "text-emerald-700"}`}>{mv.quantity > 0 ? `+${mv.quantity}` : mv.quantity}</td>
                    <td className="text-right">
                      {!mv.orderId && <ConfirmAction action={deleteStockMovementAction} fields={{ id: mv.id }} label="Desfazer" confirmLabel="Confirmar" small />}
                    </td>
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
