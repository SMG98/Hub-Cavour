import Link from "next/link";
import { CavourLogo } from "@/components/logo";
import { EmptyState, Money, PageHeader, Percent, Stat, StockBadge } from "@/components/ui";
import { getDb } from "@/db/client";
import { PRODUCT_TYPES, type ProductType } from "@/db/schema";
import { PRODUCT_TYPE_LABELS, PRODUCT_TYPE_PLURAL } from "@/lib/labels";
import { catalogOverview, listProducts, marginInfo, type ProductFilter } from "@/modules/produtos/products";

export const metadata = { title: "Produtos" };

type SP = { q?: string; categoria?: string; status?: string; baixo?: string };

function href(sp: SP, patch: Partial<SP>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...sp, ...patch })) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `/produtos?${s}` : "/produtos";
}

export default async function ProdutosPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const db = getDb();
  const category = PRODUCT_TYPES.includes(sp.categoria as ProductType) ? (sp.categoria as ProductType) : null;
  const status = (["ativos", "inativos", "todos"] as const).find((s) => s === sp.status) ?? "ativos";
  const filter: ProductFilter = { q: sp.q?.trim() || null, category, status, lowStock: sp.baixo === "1" };
  const rows = listProducts(db, filter);
  const ov = catalogOverview(db);
  const filtered = Boolean(filter.q || category || status !== "ativos" || filter.lowStock);

  return (
    <>
      <PageHeader
        title="Produtos"
        description="O catálogo da CAVOUR: cada modelo com fotos, cores, numeração, custo, preço e estoque."
        actions={<Link href="/produtos/novo" className="btn btn-primary">+ Novo produto</Link>}
      />

      <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Produtos ativos" value={ov.products} hint="modelos no catálogo" />
        <Stat label="Peças em estoque" value={ov.pieces.toLocaleString("pt-BR")} hint={ov.outVariants ? `${ov.outVariants} variação(ões) esgotada(s)` : "nenhuma variação esgotada"} />
        <Stat label="Estoque a preço de custo" value={<Money cents={ov.stockCostCents} />} hint={<>A preço de venda: <Money cents={ov.stockPriceCents} /></>} />
        <Stat
          label="Estoque baixo"
          tone={ov.lowVariants ? "warning" : "default"}
          value={ov.lowVariants}
          hint={ov.lowVariants ? <Link className="link" href="/produtos/estoque?nivel=baixo">Ver o que repor</Link> : "variação(ões) para repor"}
        />
      </div>

      <div className="mt-8 mb-5 space-y-3">
        <nav aria-label="Categorias" className="flex flex-wrap gap-2">
          {[null, ...PRODUCT_TYPES].map((c) => {
            const active = c === category;
            return (
              <Link
                key={c ?? "todas"}
                href={href(sp, { categoria: c ?? undefined })}
                aria-current={active ? "page" : undefined}
                className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors duration-200 ${
                  active ? "border-ink-900 bg-ink-900 text-white" : "border-stone-300 bg-white text-stone-700 hover:border-ink-700/40 hover:text-ink-900"
                }`}
              >
                {c ? PRODUCT_TYPE_PLURAL[c] : "Todos"}
              </Link>
            );
          })}
        </nav>
        <form method="get" className="card flex flex-wrap items-end gap-3 p-3" role="search">
          {category && <input type="hidden" name="categoria" value={category} />}
          <div className="min-w-56 flex-1">
            <label htmlFor="q" className="label text-xs">Buscar</label>
            <input id="q" name="q" type="search" defaultValue={sp.q ?? ""} className="input py-1.5" placeholder="Nome, código, cor, coleção ou material" />
          </div>
          <div>
            <label htmlFor="status" className="label text-xs">Mostrar</label>
            <select id="status" name="status" defaultValue={status} className="input py-1.5">
              <option value="ativos">Ativos</option>
              <option value="inativos">Desativados</option>
              <option value="todos">Todos</option>
            </select>
          </div>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" name="baixo" value="1" defaultChecked={filter.lowStock} className="h-4 w-4" /> Só estoque baixo
          </label>
          <button className="btn btn-secondary">Filtrar</button>
        </form>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={filtered ? "Nenhum produto encontrado." : "Nenhum produto cadastrado ainda."}
          description={filtered ? "Tente outra busca ou limpe os filtros." : "Cadastre seus modelos com fotos, cores, numeração, custo e preço. Depois é só escolher o produto ao lançar um pedido de cliente."}
          action={filtered ? <Link href="/produtos" className="btn btn-secondary">Limpar filtros</Link> : <Link href="/produtos/novo" className="btn btn-primary">Cadastrar primeiro produto</Link>}
        />
      ) : (
        <ul className="stagger grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="Produtos">
          {rows.map((p) => {
            const m = marginInfo(p.costCents, p.priceCents);
            return (
              <li key={p.id}>
                <Link
                  href={`/produtos/${p.id}`}
                  className="card card-interactive group flex h-full flex-col overflow-hidden focus-visible:ring-4 focus-visible:ring-ink-700/20 focus-visible:outline-none"
                >
                  <div className={`relative aspect-square overflow-hidden border-b border-line ${p.coverPhotoId ? "bg-white" : "bg-linear-to-b from-silver-100 to-silver-200"}`}>
                    {p.coverPhotoId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/fotos/${p.coverPhotoId}`}
                        alt={p.name}
                        loading="lazy"
                        className="size-full object-contain p-5 pb-10 transition-transform duration-700 ease-(--ease-lux) group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="grid size-full place-items-center">
                        <CavourLogo title="" className="h-24 w-auto text-silver-300 transition-transform duration-700 ease-(--ease-lux) group-hover:scale-105" />
                      </div>
                    )}
                    <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                      {p.archivedAt && <span className="badge bg-stone-800/85 text-white">Desativado</span>}
                      {p.wishedQty > 0 && <span className="badge bg-amber-100/95 text-amber-900">{p.wishedQty} desejo(s)</span>}
                    </div>
                    <div className="absolute right-3 bottom-3">
                      <StockBadge stock={p.totalStock} threshold={p.lowVariants ? p.totalStock : 0} suffix=" em estoque" />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="eyebrow">{PRODUCT_TYPE_LABELS[p.category]}{p.collection ? ` · ${p.collection}` : ""}</span>
                      <span className="font-mono text-[11px] text-stone-400">{p.sku}</span>
                    </div>
                    <h2 className="mt-1.5 font-display text-[1.45rem] leading-tight font-semibold text-ink-900">{p.name}</h2>
                    {(p.colors || p.sizes) && (
                      <p className="mt-1 line-clamp-2 text-xs text-stone-500">{[p.colors, p.sizes && `Tam. ${p.sizes}`].filter(Boolean).join(" · ")}</p>
                    )}
                    <div className="mt-auto flex items-end justify-between gap-2 border-t border-line pt-3">
                      <div>
                        <p className="text-lg font-semibold text-ink-900"><Money cents={p.priceCents} /></p>
                        {p.soldQty > 0 && <p className="text-xs text-stone-500">{p.soldQty} vendido(s)</p>}
                      </div>
                      {m && (
                        <p className="text-right text-xs text-stone-500">
                          Margem
                          <br />
                          <Percent value={m.marginPct} className="text-sm font-semibold text-ink-900" />
                        </p>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
