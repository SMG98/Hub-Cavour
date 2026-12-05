"use client";

import { useState } from "react";
import { ActionForm, SelectField, SubmitButton, TextField } from "@/components/form";
import type { FormState } from "@/lib/form-state";

const KINDS = [
  { value: "entrada", label: "Entrada", hint: "Chegou mercadoria da fábrica." },
  { value: "saida", label: "Saída", hint: "Perda, defeito, brinde, troca." },
  { value: "ajuste", label: "Contagem", hint: "Contei a prateleira: corrige o saldo." },
];

/** Registrar entrada, saída avulsa ou ajuste por contagem numa variação. Vendas saem sozinhas pelos pedidos. */
export function StockMovementForm({
  action,
  variants,
  today,
  defaultVariantId,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  variants: { value: string; label: string }[];
  today: string;
  defaultVariantId?: number;
}) {
  const [kind, setKind] = useState("entrada");
  return (
    <ActionForm action={action} defaults={{ date: today, variantId: defaultVariantId ?? (variants.length === 1 ? variants[0].value : null) }} className="space-y-4" ariaLabel="Movimentar estoque">
      <SelectField name="variantId" label="Variação" options={variants} placeholder={variants.length === 1 ? undefined : "Escolha…"} required />
      <div>
        <span className="label">Tipo</span>
        <div role="radiogroup" aria-label="Tipo de movimentação" className="grid grid-cols-3 gap-1 rounded-lg bg-stone-100 p-1">
          {KINDS.map((k) => (
            <label
              key={k.value}
              className={`cursor-pointer rounded-md px-2 py-1.5 text-center text-sm font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ink-700/30 ${
                kind === k.value ? "bg-white text-ink-900 shadow-sm" : "text-stone-600 hover:text-ink-900"
              }`}
            >
              <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} className="sr-only" />
              {k.label}
            </label>
          ))}
        </div>
        <p className="hint">{KINDS.find((k) => k.value === kind)!.hint}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <TextField name="quantity" label={kind === "ajuste" ? "Peças contadas" : "Quantidade"} required />
        <TextField name="date" label="Data" type="date" required />
      </div>
      <TextField name="note" label="Observação" placeholder={kind === "entrada" ? "Ex.: lote de dezembro" : "Ex.: sola com defeito"} />
      <SubmitButton>Registrar</SubmitButton>
    </ActionForm>
  );
}
