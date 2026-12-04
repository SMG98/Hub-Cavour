"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import type { OrderStatus, ProductType, SalesChannel } from "@/db/schema";
import type { FormState } from "@/lib/form-state";
import { ORDER_STATUS_HINTS, ORDER_STATUS_LABELS, PRODUCT_TYPE_LABELS, SALES_CHANNEL_LABELS } from "@/lib/labels";
import { formatBRL, parseMoneyToCents } from "@/lib/money";

type Line = { key: string; productType: string; description: string; quantity: string; unitPrice: string };

export type OrderFormValues = {
  id?: number;
  customerId: string;
  orderDate: string;
  status: string;
  channel: string;
  notes: string;
  items: Omit<Line, "key">[];
};

// Listas a partir dos rótulos: evita levar o schema do banco para o navegador.
const ORDER_STATUSES = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[];
const PRODUCT_TYPES = Object.keys(PRODUCT_TYPE_LABELS) as ProductType[];
const SALES_CHANNELS = Object.keys(SALES_CHANNEL_LABELS) as SalesChannel[];

let seq = 0;
const k = () => `l${++seq}`;
const blank = (): Line => ({ key: k(), productType: "", description: "", quantity: "1", unitPrice: "" });

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Salvando…" : label}
    </button>
  );
}

export function OrderForm({
  action,
  initial,
  customers,
  isEdit = false,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  initial: OrderFormValues;
  customers: { id: number; name: string }[];
  isEdit?: boolean;
}) {
  const [state, formAction] = useActionState(action, {} as FormState);
  const errors = state.fieldErrors ?? {};
  const [f, setF] = useState({
    customerId: initial.customerId,
    orderDate: initial.orderDate,
    status: initial.status,
    channel: initial.channel,
    notes: initial.notes,
  });
  const [lines, setLines] = useState<Line[]>(() =>
    initial.items.length ? initial.items.map((l) => ({ ...l, key: k() })) : [blank()],
  );

  const lineTotals = lines.map((l) => {
    const q = /^\d+$/.test(l.quantity.trim()) ? Number(l.quantity) : null;
    const p = parseMoneyToCents(l.unitPrice);
    return q && p ? q * p : null;
  });
  const total = lineTotals.reduce<number>((s, v) => s + (v ?? 0), 0);
  const isWish = f.status === "desejado";

  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((s) => ({ ...s, [key]: e.target.value }));
  const updateLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const err = (key: string) => (errors[key] ? <p className="field-error">{errors[key]}</p> : null);

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(lines.map(({ productType, description, quantity, unitPrice }) => ({ productType, description, quantity, unitPrice })))}
      />
      {state.error && <div role="alert" className="alert-error">{state.error}</div>}

      <fieldset className="card grid gap-4 p-5 sm:grid-cols-2">
        <legend className="sr-only">Pedido</legend>
        <div>
          <label className="label" htmlFor="o-cust">Cliente <span className="text-red-700">*</span></label>
          <select id="o-cust" name="customerId" value={f.customerId} onChange={set("customerId")} className="input" aria-invalid={errors.customerId ? true : undefined}>
            <option value="">Escolha…</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {err("customerId")}
          {!customers.length && <p className="hint">Nenhum cliente cadastrado. <Link className="link" href="/clientes/novo">Cadastre um cliente</Link>.</p>}
        </div>
        <div>
          <label className="label" htmlFor="o-date">Data <span className="text-red-700">*</span></label>
          <input id="o-date" type="date" name="orderDate" value={f.orderDate} onChange={set("orderDate")} className="input" aria-invalid={errors.orderDate ? true : undefined} />
          {err("orderDate")}
        </div>
        <div className="sm:col-span-2">
          <span className="label">Situação <span className="text-red-700">*</span></span>
          <div role="radiogroup" aria-label="Situação" className="grid gap-2 sm:grid-cols-3">
            {ORDER_STATUSES.map((s) => (
              <label key={s} className={`card flex cursor-pointer items-start gap-2 p-3 text-sm ${f.status === s ? "border-brand-600 bg-brand-50" : ""}`}>
                <input type="radio" name="status" value={s} checked={f.status === s} onChange={set("status")} className="mt-0.5 h-4 w-4" />
                <span>
                  <span className="block font-medium">{ORDER_STATUS_LABELS[s]}</span>
                  <span className="block text-xs text-stone-500">{ORDER_STATUS_HINTS[s]}</span>
                </span>
              </label>
            ))}
          </div>
          {err("status")}
        </div>
        <div>
          <label className="label" htmlFor="o-channel">Canal de venda</label>
          <select id="o-channel" name="channel" value={f.channel} onChange={set("channel")} className="input" aria-invalid={errors.channel ? true : undefined}>
            <option value="">Não informado</option>
            {SALES_CHANNELS.map((c) => <option key={c} value={c}>{SALES_CHANNEL_LABELS[c]}</option>)}
          </select>
          {err("channel")}
        </div>
      </fieldset>

      <fieldset className="card p-5">
        <legend className="sr-only">Produtos</legend>
        <h2 className="mb-1 font-display text-xl font-semibold text-ink-900">Produtos</h2>
        <p className="mb-3 text-sm text-stone-600">
          Coloque todos os produtos do mesmo dia num pedido só.{isWish && " Em desejos, o preço é opcional."}
        </p>
        <div className="space-y-3">
          {lines.map((l, i) => (
            <div key={l.key} className="grid grid-cols-2 gap-2 border-b border-stone-100 pb-3 sm:grid-cols-[10rem_1fr_5rem_8rem_7rem_auto] sm:items-start sm:border-0 sm:pb-0">
              <div>
                <label className="label text-xs" htmlFor={`t-${l.key}`}>Produto</label>
                <select id={`t-${l.key}`} value={l.productType} onChange={(e) => updateLine(i, { productType: e.target.value })} className="input" aria-invalid={errors[`items.${i}.productType`] ? true : undefined}>
                  <option value="">Escolha…</option>
                  {PRODUCT_TYPES.map((p) => <option key={p} value={p}>{PRODUCT_TYPE_LABELS[p]}</option>)}
                </select>
                {err(`items.${i}.productType`)}
              </div>
              <div>
                <label className="label text-xs" htmlFor={`d-${l.key}`}>Modelo, cor, tamanho</label>
                <input id={`d-${l.key}`} value={l.description} onChange={(e) => updateLine(i, { description: e.target.value })} className="input" placeholder="Ex.: Oxford marrom 41" />
              </div>
              <div>
                <label className="label text-xs" htmlFor={`q-${l.key}`}>Qtd.</label>
                <input id={`q-${l.key}`} inputMode="numeric" value={l.quantity} onChange={(e) => updateLine(i, { quantity: e.target.value })} className="input tabular-nums" aria-invalid={errors[`items.${i}.quantity`] ? true : undefined} />
                {err(`items.${i}.quantity`)}
              </div>
              <div>
                <label className="label text-xs" htmlFor={`u-${l.key}`}>Preço unitário (R$)</label>
                <input id={`u-${l.key}`} inputMode="decimal" placeholder={isWish ? "opcional" : "0,00"} value={l.unitPrice} onChange={(e) => updateLine(i, { unitPrice: e.target.value })} className="input tabular-nums" aria-invalid={errors[`items.${i}.unitPrice`] ? true : undefined} />
                {err(`items.${i}.unitPrice`)}
              </div>
              <div>
                <span className="label text-xs">Total</span>
                <div className="py-2 text-right font-medium tabular-nums">{lineTotals[i] != null ? formatBRL(lineTotals[i]!) : "—"}</div>
              </div>
              <div className="flex items-end sm:pt-6">
                {lines.length > 1 && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label={`Remover produto ${i + 1}`}>
                    Remover
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        {err("items")}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLines((ls) => [...ls, blank()])}>
            + Adicionar produto
          </button>
          <div className="text-lg font-semibold">
            Total: <span className="tabular-nums" data-testid="order-total">{formatBRL(total)}</span>
          </div>
        </div>
      </fieldset>

      <fieldset className="card p-5">
        <legend className="sr-only">Observações</legend>
        <label className="label" htmlFor="o-notes">Observações</label>
        <textarea id="o-notes" name="notes" rows={3} value={f.notes} onChange={set("notes")} className="input" placeholder="Ex.: presente de aniversário, entrega combinada para sexta." />
      </fieldset>

      <Submit label={isEdit ? "Salvar alterações" : "Salvar pedido"} />
    </form>
  );
}
