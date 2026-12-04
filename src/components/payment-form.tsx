import { ActionForm, CategoryPicker, MoneyField, SelectField, SubmitButton, TextArea, TextField } from "@/components/form";
import type { FormState } from "@/lib/form-state";
import { PAYMENT_METHOD_LABELS } from "@/lib/labels";

export function PaymentForm({
  action,
  defaults,
  hidden,
  expenseTypes,
  categories,
  submitLabel,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  defaults: Record<string, string | number | null | undefined>;
  hidden: Record<string, string | number>;
  expenseTypes: { id: string; label: string }[];
  categories: { id: number; name: string; archivedAt?: string | null }[];
  submitLabel: string;
}) {
  return (
    <ActionForm action={action} defaults={defaults} className="card space-y-4 p-5" ariaLabel="Pagamento">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="paidDate" label="Data do pagamento" type="date" required />
        <MoneyField name="amount" label="Valor pago" required />
      </div>
      <SelectField
        name="method"
        label="Forma de pagamento usada"
        required
        placeholder="Escolha…"
        options={Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({ value, label }))}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField name="expenseTypeId" label="Tipo de despesa" required placeholder="Escolha…" options={expenseTypes.map((t) => ({ value: t.id, label: t.label }))} />
        <CategoryPicker categories={categories} defaultValue={defaults.categoryId ? Number(defaults.categoryId) : null} />
      </div>
      <TextArea name="notes" label="Observações" />
      <SubmitButton>{submitLabel}</SubmitButton>
    </ActionForm>
  );
}
