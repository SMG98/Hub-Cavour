"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/form-state";
import { PAYMENT_METHOD_LABELS } from "@/lib/labels";
import { centsToInput, formatBRL, lineTotalCents, parseMoneyToCents, parseQuantityToMilli } from "@/lib/money";
import { addMonths } from "@/lib/dates";

type Line = { key: string; description: string; quantity: string; unitPrice: string };
type Inst = { key: string; id?: number | null; dueDate: string; amount: string; paidCents?: number };

export type PayableFormValues = {
  id?: number;
  supplierId: string;
  orderDate: string;
  paymentMethod: string;
  reference: string;
  notes: string;
  defaultExpenseTypeId: string;
  defaultCategoryId: string;
  items: Omit<Line, "key">[];
  installments: Omit<Inst, "key">[];
  idempotencyKey?: string;
};

let seq = 0;
const k = () => `k${++seq}`;

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Salvando…" : label}
    </button>
  );
}

export function PayableForm({
  action,
  initial,
  suppliers,
  expenseTypes,
  categories,
  isEdit = false,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  initial: PayableFormValues;
  suppliers: { id: number; name: string }[];
  expenseTypes: { id: string; label: string }[];
  categories: { id: number; name: string; archivedAt?: string | null }[];
  isEdit?: boolean;
}) {
  const [state, formAction] = useActionState(action, {} as FormState);
  const errors = state.fieldErrors ?? {};
  const [f, setF] = useState({
    supplierId: initial.supplierId,
    orderDate: initial.orderDate,
    paymentMethod: initial.paymentMethod,
    reference: initial.reference,
    notes: initial.notes,
    defaultExpenseTypeId: initial.defaultExpenseTypeId,
    defaultCategoryId: initial.defaultCategoryId,
  });
  const [lines, setLines] = useState<Line[]>(() =>
    (initial.items.length ? initial.items : [{ description: "", quantity: "1", unitPrice: "" }]).map((l) => ({ ...l, key: k() })),
  );
  const [insts, setInsts] = useState<Inst[]>(() =>
    (initial.installments.length ? initial.installments : [{ dueDate: "", amount: "" }]).map((i) => ({ ...i, key: k() })),
  );
  // Com uma parcela só e sem edição manual, o valor acompanha o total do pedido.
  const [autoAmount, setAutoAmount] = useState(!isEdit);
  const [alreadyPaid, setAlreadyPaid] = useState(false);

  const lineTotals = lines.map((l) => {
    const q = parseQuantityToMilli(l.quantity);
    const p = parseMoneyToCents(l.unitPrice);
    return q && p ? lineTotalCents(q, p) : null;
  });
  const total = lineTotals.reduce<number>((s, v) => s + (v ?? 0), 0);
  const instSum = insts.reduce((s, i) => s + (parseMoneyToCents(i.amount) ?? 0), 0);
  const effectiveInsts =
    autoAmount && insts.length === 1 ? [{ ...insts[0], amount: total ? centsToInput(total) : "" }] : insts;
  const effectiveSum = autoAmount && insts.length === 1 ? total : instSum;
  const diff = total - effectiveSum;

  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((s) => ({ ...s, [key]: e.target.value }));

  const updateLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const updateInst = (i: number, patch: Partial<Inst>) => {
    setAutoAmount(false);
    setInsts((xs) => (autoAmount && xs.length === 1 ? [{ ...xs[0], amount: total ? centsToInput(total) : "" }] : xs).map((x, j) => (j === i ? { ...x, ...patch } : x)));
  };

  function splitEvenly(n: number) {
    if (!total || n < 1) return;
    const first = insts[0]?.dueDate || f.orderDate;
    const base = Math.floor(total / n);
    const rest = total - base * n;
    const kept = insts.filter((x) => x.id);
    const next: Inst[] = Array.from({ length: n }, (_, i) => ({
      key: k(),
      id: kept[i]?.id ?? null,
      paidCents: kept[i]?.paidCents,
      dueDate: first ? addMonths(first, i) : "",
      amount: centsToInput(base + (i === 0 ? rest : 0)),
    }));
    setAutoAmount(false);
    setInsts(next);
  }

  const err = (key: string) => (errors[key] ? <p className="field-error">{errors[key]}</p> : null);

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {initial.idempotencyKey && <input type="hidden" name="idempotencyKey" value={initial.idempotencyKey} />}
      <input type="hidden" name="items" value={JSON.stringify(lines.map(({ description, quantity, unitPrice }) => ({ description, quantity, unitPrice })))} />
      <input type="hidden" name="installments" value={JSON.stringify(effectiveInsts.map(({ id, dueDate, amount }) => ({ id, dueDate, amount })))} />
      {alreadyPaid && <input type="hidden" name="alreadyPaid" value="1" />}

      {state.error && <div role="alert" className="alert-error">{state.error}</div>}

      <fieldset className="card grid gap-4 p-5 sm:grid-cols-2">
        <legend className="sr-only">Pedido</legend>
        <div>
          <label className="label" htmlFor="p-date">Data do pedido <span className="text-red-700">*</span></label>
          <input id="p-date" type="date" name="orderDate" value={f.orderDate} onChange={set("orderDate")} className="input" aria-invalid={errors.orderDate ? true : undefined} />
          {err("orderDate")}
        </div>
        <div>
          <label className="label" htmlFor="p-sup">Fornecedor <span className="text-red-700">*</span></label>
          <select id="p-sup" name="supplierId" value={f.supplierId} onChange={set("supplierId")} className="input" aria-invalid={errors.supplierId ? true : undefined}>
            <option value="">Escolha…</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {err("supplierId")}
          {!suppliers.length && <p className="hint">Nenhum fornecedor ativo. <Link className="link" href="/fornecedores/novo?next=conta">Cadastre um fornecedor</Link>.</p>}
        </div>
        <div>
          <label className="label" htmlFor="p-ref">Referência do pedido ou nota (opcional)</label>
          <input id="p-ref" name="reference" value={f.reference} onChange={set("reference")} className="input" placeholder="Ex.: NF 1234" />
        </div>
        <div>
          <label className="label" htmlFor="p-method">Forma de pagamento combinada <span className="text-red-700">*</span></label>
          <select id="p-method" name="paymentMethod" value={f.paymentMethod} onChange={set("paymentMethod")} className="input" aria-invalid={errors.paymentMethod ? true : undefined}>
            <option value="">Escolha…</option>
            {Object.entries(PAYMENT_METHOD_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {err("paymentMethod")}
        </div>
      </fieldset>

      <fieldset className="card p-5">
        <legend className="sr-only">Itens</legend>
        <h2 className="mb-3 font-display text-xl font-semibold text-ink-900">Produtos ou serviços</h2>
        <div className="space-y-3">
          {lines.map((l, i) => (
            <div key={l.key} className="grid grid-cols-2 gap-2 border-b border-stone-100 pb-3 sm:grid-cols-[1fr_6rem_9rem_8rem_auto] sm:items-start sm:border-0 sm:pb-0">
              <div className="col-span-2 sm:col-span-1">
                <label className="label text-xs" htmlFor={`d-${l.key}`}>Descrição</label>
                <input id={`d-${l.key}`} value={l.description} onChange={(e) => updateLine(i, { description: e.target.value })} className="input" aria-invalid={errors[`items.${i}.description`] ? true : undefined} />
                {err(`items.${i}.description`)}
              </div>
              <div>
                <label className="label text-xs" htmlFor={`q-${l.key}`}>Qtd.</label>
                <input id={`q-${l.key}`} inputMode="decimal" value={l.quantity} onChange={(e) => updateLine(i, { quantity: e.target.value })} className="input tabular-nums" aria-invalid={errors[`items.${i}.quantity`] ? true : undefined} />
                {err(`items.${i}.quantity`)}
              </div>
              <div>
                <label className="label text-xs" htmlFor={`u-${l.key}`}>Preço unitário (R$)</label>
                <input id={`u-${l.key}`} inputMode="decimal" placeholder="0,00" value={l.unitPrice} onChange={(e) => updateLine(i, { unitPrice: e.target.value })} className="input tabular-nums" aria-invalid={errors[`items.${i}.unitPrice`] ? true : undefined} />
                {err(`items.${i}.unitPrice`)}
              </div>
              <div>
                <span className="label text-xs">Total</span>
                <div className="py-2 text-right font-medium tabular-nums">{lineTotals[i] != null ? formatBRL(lineTotals[i]!) : "—"}</div>
              </div>
              <div className="flex items-end sm:pt-6">
                {lines.length > 1 && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label={`Remover item ${i + 1}`}>
                    Remover
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        {err("items")}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLines((ls) => [...ls, { key: k(), description: "", quantity: "1", unitPrice: "" }])}>
            + Adicionar item
          </button>
          <div className="text-lg font-semibold">
            Total do pedido: <span className="tabular-nums" data-testid="payable-total">{formatBRL(total)}</span>
          </div>
        </div>
      </fieldset>

      <fieldset className="card p-5">
        <legend className="sr-only">Vencimentos</legend>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-ink-900">Vencimento e parcelas</h2>
          <div className="flex items-center gap-2 text-sm">
            <span>Dividir igualmente em</span>
            {[2, 3, 4, 6].map((n) => (
              <button key={n} type="button" className="btn btn-secondary btn-sm" onClick={() => splitEvenly(n)} disabled={!total}>{n}x</button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          {effectiveInsts.map((x, i) => (
            <div key={x.key} className="grid grid-cols-[2.5rem_1fr_1fr_auto] items-start gap-2">
              <div className="pt-2 text-sm text-stone-500">{i + 1}ª</div>
              <div>
                <label className="sr-only" htmlFor={`dd-${x.key}`}>Vencimento da parcela {i + 1}</label>
                <input id={`dd-${x.key}`} type="date" value={x.dueDate} onChange={(e) => updateInst(i, { dueDate: e.target.value })} className="input" aria-invalid={errors[`installments.${i}.dueDate`] ? true : undefined} aria-label={`Vencimento da parcela ${i + 1}`} />
                {err(`installments.${i}.dueDate`)}
              </div>
              <div>
                <label className="sr-only" htmlFor={`am-${x.key}`}>Valor da parcela {i + 1}</label>
                <input id={`am-${x.key}`} inputMode="decimal" placeholder="0,00" value={x.amount} onChange={(e) => updateInst(i, { amount: e.target.value })} className="input tabular-nums" aria-invalid={errors[`installments.${i}.amount`] ? true : undefined} aria-label={`Valor da parcela ${i + 1}`} />
                {err(`installments.${i}.amount`)}
                {x.paidCents ? <p className="hint">Já pago: {formatBRL(x.paidCents)}</p> : null}
              </div>
              <div>
                {effectiveInsts.length > 1 && !x.paidCents && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setAutoAmount(false); setInsts(effectiveInsts.filter((_, j) => j !== i)); }} aria-label={`Remover parcela ${i + 1}`}>
                    Remover
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        {err("installments")}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              const last = effectiveInsts[effectiveInsts.length - 1];
              setAutoAmount(false);
              setInsts([...effectiveInsts, { key: k(), dueDate: last?.dueDate ? addMonths(last.dueDate, 1) : "", amount: diff > 0 ? centsToInput(diff) : "" }]);
            }}
          >
            + Adicionar parcela
          </button>
          <p className={`text-sm ${diff === 0 ? "text-emerald-700" : "text-amber-800"}`} aria-live="polite">
            Soma das parcelas: <span className="tabular-nums">{formatBRL(effectiveSum)}</span>
            {diff !== 0 && <> · falta{diff < 0 ? " remover" : "m"} <span className="tabular-nums">{formatBRL(Math.abs(diff))}</span></>}
          </p>
        </div>
      </fieldset>

      <fieldset className="card grid gap-4 p-5 sm:grid-cols-2">
        <legend className="sr-only">Classificação e observações</legend>
        <p className="text-sm text-stone-600 sm:col-span-2">Classificação padrão para os pagamentos (opcional). Ela vem preenchida ao registrar cada pagamento.</p>
        <div>
          <label className="label" htmlFor="p-type">Tipo de despesa</label>
          <select id="p-type" name="defaultExpenseTypeId" value={f.defaultExpenseTypeId} onChange={set("defaultExpenseTypeId")} className="input">
            <option value="">Definir no pagamento</option>
            {expenseTypes.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          {err("defaultExpenseTypeId")}
        </div>
        <div>
          <label className="label" htmlFor="p-cat">Categoria</label>
          <select id="p-cat" name="defaultCategoryId" value={f.defaultCategoryId} onChange={set("defaultCategoryId")} className="input">
            <option value="">Definir no pagamento</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.archivedAt ? " (arquivada)" : ""}</option>)}
          </select>
          {err("defaultCategoryId")}
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="p-notes">Observações</label>
          <textarea id="p-notes" name="notes" rows={3} value={f.notes} onChange={set("notes")} className="input" />
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-4">
        <Submit label={isEdit ? "Salvar alterações" : "Salvar conta a pagar"} />
        {!isEdit && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={alreadyPaid} onChange={(e) => setAlreadyPaid(e.target.checked)} className="h-4 w-4" />
            Este pedido já foi pago — registrar o pagamento em seguida
          </label>
        )}
      </div>
    </form>
  );
}
