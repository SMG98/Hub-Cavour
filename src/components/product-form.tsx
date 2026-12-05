"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import type { ProductType } from "@/db/schema";
import type { FormState } from "@/lib/form-state";
import { DEFAULT_SIZES, PRODUCT_TYPE_LABELS } from "@/lib/labels";
import { formatBRL, parseMoneyToCents } from "@/lib/money";

type VariantLine = { key: string; id?: number; color: string; size: string; sku: string; initialStock: string; stock?: number };

export type ProductFormValues = {
  id?: number;
  category: string;
  name: string;
  sku: string;
  collection: string;
  material: string;
  description: string;
  supplierId: string;
  cost: string;
  price: string;
  lowStockThreshold: string;
  variants: Omit<VariantLine, "key">[];
};

const CATEGORIES = Object.keys(PRODUCT_TYPE_LABELS) as ProductType[];

let seq = 0;
const k = () => `v${++seq}`;
const blank = (color = "", size = ""): VariantLine => ({ key: k(), color, size, sku: "", initialStock: "" });

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Salvando…" : label}
    </button>
  );
}

function pct(n: number) {
  return `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

export function ProductForm({
  action,
  initial,
  suppliers,
  skuSuggestions,
  isEdit = false,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  initial: ProductFormValues;
  suppliers: { id: number; name: string }[];
  skuSuggestions: Record<ProductType, string>;
  isEdit?: boolean;
}) {
  const [state, formAction] = useActionState(action, {} as FormState);
  const errors = state.fieldErrors ?? {};
  const [f, setF] = useState({
    category: initial.category,
    name: initial.name,
    sku: initial.sku,
    collection: initial.collection,
    material: initial.material,
    description: initial.description,
    supplierId: initial.supplierId,
    cost: initial.cost,
    price: initial.price,
    lowStockThreshold: initial.lowStockThreshold,
  });
  const [lines, setLines] = useState<VariantLine[]>(() =>
    initial.variants.length ? initial.variants.map((v) => ({ ...v, key: k() })) : [blank()],
  );
  const [gridColor, setGridColor] = useState("");
  const [gridSizes, setGridSizes] = useState(DEFAULT_SIZES[(initial.category as ProductType) || "sapato"] ?? "");

  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((s) => ({ ...s, [key]: e.target.value }));
  const updateLine = (i: number, patch: Partial<VariantLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const err = (key: string) => (errors[key] ? <p className="field-error">{errors[key]}</p> : null);

  const cost = parseMoneyToCents(f.cost);
  const price = parseMoneyToCents(f.price);
  const margin = cost != null && price ? { profit: price - cost, pct: ((price - cost) / price) * 100, markup: cost > 0 ? price / cost : null } : null;
  const totalInitial = lines.reduce((s, l) => s + (l.id ? (l.stock ?? 0) : /^\d+$/.test(l.initialStock) ? Number(l.initialStock) : 0), 0);

  function chooseCategory(c: ProductType) {
    setF((s) => ({ ...s, category: c }));
    setGridSizes(DEFAULT_SIZES[c]);
  }

  /** Gera uma linha por tamanho para a cor informada, sem repetir as que já existem. */
  function generateGrid() {
    const sizes = gridSizes.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
    const color = gridColor.trim();
    if (!sizes.length && !color) return;
    setLines((ls) => {
      const kept = ls.filter((l) => l.id || l.color.trim() || l.size.trim() || l.initialStock.trim());
      const has = new Set(kept.map((l) => `${l.color.trim().toLowerCase()}|${l.size.trim().toLowerCase()}`));
      const add = (sizes.length ? sizes : [""])
        .filter((s) => !has.has(`${color.toLowerCase()}|${s.toLowerCase()}`))
        .map((s) => blank(color, s));
      return [...kept, ...add].length ? [...kept, ...add] : [blank()];
    });
    setGridColor("");
  }

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input
        type="hidden"
        name="variants"
        value={JSON.stringify(lines.map(({ id, color, size, sku, initialStock }) => ({ id, color, size, sku, initialStock })))}
      />
      {state.error && <div role="alert" className="alert-error">{state.error}</div>}

      {/* Identificação */}
      <fieldset className="card space-y-5 p-5 sm:p-6">
        <legend className="sr-only">Produto</legend>
        <div>
          <p className="eyebrow mb-1">Passo 1</p>
          <h2 className="font-display text-2xl font-semibold text-ink-900">O produto</h2>
        </div>
        <div>
          <span className="label">Categoria <span className="text-red-700">*</span></span>
          <div role="radiogroup" aria-label="Categoria" className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <label
                key={c}
                className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-medium transition-colors duration-200 has-focus-visible:ring-4 has-focus-visible:ring-ink-700/20 ${
                  f.category === c ? "border-ink-900 bg-ink-900 text-white" : "border-stone-300 bg-white text-stone-700 hover:border-ink-700/40"
                }`}
              >
                <input type="radio" name="category" value={c} checked={f.category === c} onChange={() => chooseCategory(c)} className="sr-only" />
                {PRODUCT_TYPE_LABELS[c]}
              </label>
            ))}
          </div>
          {err("category")}
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
          <div>
            <label className="label" htmlFor="p-name">Nome do produto <span className="text-red-700">*</span></label>
            <input id="p-name" name="name" value={f.name} onChange={set("name")} className="input" placeholder="Ex.: Oxford Milano" aria-invalid={errors.name ? true : undefined} autoFocus={!isEdit} />
            {err("name")}
          </div>
          <div>
            <label className="label" htmlFor="p-sku">Código (SKU)</label>
            <input
              id="p-sku"
              name="sku"
              value={f.sku}
              onChange={set("sku")}
              className="input font-mono uppercase"
              placeholder={f.category ? `${skuSuggestions[f.category as ProductType]} (automático)` : "automático"}
              aria-invalid={errors.sku ? true : undefined}
            />
            {err("sku") ?? <p className="hint">Deixe em branco para gerar sozinho.</p>}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="p-col">Linha ou coleção</label>
            <input id="p-col" name="collection" value={f.collection} onChange={set("collection")} className="input" placeholder="Ex.: Clássicos" />
          </div>
          <div>
            <label className="label" htmlFor="p-mat">Material</label>
            <input id="p-mat" name="material" value={f.material} onChange={set("material")} className="input" placeholder="Ex.: Couro de bezerro" />
          </div>
          <div>
            <label className="label" htmlFor="p-sup">Fornecedor / fábrica</label>
            <select id="p-sup" name="supplierId" value={f.supplierId} onChange={set("supplierId")} className="input" aria-invalid={errors.supplierId ? true : undefined}>
              <option value="">Não informado</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {err("supplierId")}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="p-desc">Descrição</label>
          <textarea id="p-desc" name="description" rows={3} value={f.description} onChange={set("description")} className="input" placeholder="Detalhes de acabamento, sola, forro, cuidados. Serve de base para o site e o Instagram." />
        </div>
      </fieldset>

      {/* Preço e margem */}
      <fieldset className="card p-5 sm:p-6">
        <legend className="sr-only">Preço</legend>
        <p className="eyebrow mb-1">Passo 2</p>
        <h2 className="font-display text-2xl font-semibold text-ink-900">Custo, preço e margem</h2>
        <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_1fr_1fr_1.3fr]">
          <div>
            <label className="label" htmlFor="p-cost">Custo por peça</label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-stone-500">R$</span>
              <input id="p-cost" name="cost" inputMode="decimal" placeholder="0,00" value={f.cost} onChange={set("cost")} className="input pl-10 tabular-nums" aria-invalid={errors.cost ? true : undefined} />
            </div>
            {err("cost") ?? <p className="hint">Quanto você paga na fábrica.</p>}
          </div>
          <div>
            <label className="label" htmlFor="p-price">Preço de venda</label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-stone-500">R$</span>
              <input id="p-price" name="price" inputMode="decimal" placeholder="0,00" value={f.price} onChange={set("price")} className="input pl-10 tabular-nums" aria-invalid={errors.price ? true : undefined} />
            </div>
            {err("price") ?? <p className="hint">Preço cheio para o cliente.</p>}
          </div>
          <div>
            <label className="label" htmlFor="p-low">Avisar estoque baixo com</label>
            <div className="relative">
              <input id="p-low" name="lowStockThreshold" inputMode="numeric" value={f.lowStockThreshold} onChange={set("lowStockThreshold")} className="input pr-24 tabular-nums" aria-invalid={errors.lowStockThreshold ? true : undefined} />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-stone-500">peça(s) ou menos</span>
            </div>
            {err("lowStockThreshold") ?? <p className="hint">Por variação. Use 0 para não avisar.</p>}
          </div>
          <div className="surface-ink grid grid-cols-3 items-center gap-3 px-5 py-4" aria-live="polite" data-testid="margin-box">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.18em] text-silver-400 uppercase">Lucro</p>
              <p className={`mt-1 text-lg font-semibold tabular-nums ${margin && margin.profit < 0 ? "text-red-300" : ""}`}>{margin ? formatBRL(margin.profit) : "—"}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.18em] text-silver-400 uppercase">Margem</p>
              <p className={`mt-1 text-lg font-semibold tabular-nums ${margin && margin.profit < 0 ? "text-red-300" : ""}`}>{margin ? pct(margin.pct) : "—"}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.18em] text-silver-400 uppercase">Markup</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{margin?.markup ? `${margin.markup.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}×` : "—"}</p>
            </div>
          </div>
        </div>
      </fieldset>

      {/* Variações */}
      <fieldset className="card p-5 sm:p-6">
        <legend className="sr-only">Variações</legend>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow mb-1">Passo 3</p>
            <h2 className="font-display text-2xl font-semibold text-ink-900">Cores, tamanhos e estoque</h2>
            <p className="mt-1 max-w-2xl text-sm text-stone-600">
              Cada combinação de cor e tamanho tem seu próprio estoque. Produto sem grade (ex.: carteira de uma cor só) pode ficar com uma linha em branco.
            </p>
          </div>
          <p className="text-sm text-stone-600">Total: <strong className="tabular-nums text-ink-900" data-testid="stock-total">{totalInitial}</strong> peça(s)</p>
        </div>

        <div className="mt-4 rounded-xl border border-dashed border-silver-300 bg-silver-100/50 p-4">
          <p className="text-sm font-medium text-ink-900">Gerar grade rapidamente</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
            <div>
              <label className="label text-xs" htmlFor="g-color">Cor</label>
              <input id="g-color" value={gridColor} onChange={(e) => setGridColor(e.target.value)} className="input" placeholder="Ex.: Preto" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); generateGrid(); } }} />
            </div>
            <div>
              <label className="label text-xs" htmlFor="g-sizes">Tamanhos / numeração</label>
              <input id="g-sizes" value={gridSizes} onChange={(e) => setGridSizes(e.target.value)} className="input" placeholder="Ex.: 38, 39, 40, 41, 42" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); generateGrid(); } }} />
            </div>
            <button type="button" className="btn btn-secondary" onClick={generateGrid}>Gerar variações</button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="table min-w-[38rem]" aria-label="Variações">
            <thead>
              <tr>
                <th>Cor</th>
                <th className="w-32">Tamanho</th>
                <th className="w-52">Código</th>
                <th className="w-32 text-right!">{isEdit ? "Estoque" : "Estoque hoje"}</th>
                <th className="w-12"></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={l.key}>
                  <td>
                    <input aria-label={`Cor da variação ${i + 1}`} value={l.color} onChange={(e) => updateLine(i, { color: e.target.value })} className="input py-1.5" placeholder="Ex.: Preto" aria-invalid={errors[`variants.${i}`] ? true : undefined} />
                    {err(`variants.${i}`)}
                  </td>
                  <td>
                    <input aria-label={`Tamanho da variação ${i + 1}`} value={l.size} onChange={(e) => updateLine(i, { size: e.target.value })} className="input py-1.5" placeholder="Ex.: 41" />
                  </td>
                  <td>
                    <input aria-label={`Código da variação ${i + 1}`} value={l.sku} onChange={(e) => updateLine(i, { sku: e.target.value })} className="input py-1.5 font-mono text-xs uppercase" placeholder="automático" aria-invalid={errors[`variants.${i}.sku`] ? true : undefined} />
                    {err(`variants.${i}.sku`)}
                  </td>
                  <td className="text-right">
                    {l.id ? (
                      <span className="inline-block py-1.5 font-medium tabular-nums" title="Para mudar, use “Movimentar estoque” na página do produto.">{l.stock ?? 0}</span>
                    ) : (
                      <>
                        <input aria-label={`Estoque da variação ${i + 1}`} inputMode="numeric" value={l.initialStock} onChange={(e) => updateLine(i, { initialStock: e.target.value })} className="input py-1.5 text-right tabular-nums" placeholder="0" aria-invalid={errors[`variants.${i}.stock`] ? true : undefined} />
                        {err(`variants.${i}.stock`)}
                      </>
                    )}
                  </td>
                  <td className="text-right">
                    {lines.length > 1 && (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label={`Remover variação ${i + 1}`}>
                        ✕
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLines((ls) => [...ls, blank(ls[ls.length - 1]?.color ?? "")])}>
            + Adicionar variação
          </button>
          {isEdit && <p className="text-xs text-stone-500">O estoque das variações existentes muda pela página do produto, em “Movimentar estoque”, para ficar registrado no histórico.</p>}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Submit label={isEdit ? "Salvar alterações" : "Cadastrar produto"} />
        {!isEdit && <span className="text-sm text-stone-500">Depois de salvar, você adiciona as fotos.</span>}
        {isEdit && initial.id && <Link href={`/produtos/${initial.id}`} className="btn btn-ghost">Cancelar</Link>}
      </div>
    </form>
  );
}
