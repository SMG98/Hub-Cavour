import { ActionForm, CategoryPicker, MoneyField, SelectField, SubmitButton, TextField } from "@/components/form";
import type { MovementKind } from "@/db/schema";
import type { FormState } from "@/lib/form-state";
import type { Category, ExpenseType } from "@/modules/financeiro/categories";

const DATE_LABEL: Record<MovementKind, string> = {
  entrada: "Data do recebimento",
  despesa: "Data do pagamento",
  pro_labore: "Data do pagamento",
};

export function MovementForm({
  kind,
  action,
  defaults,
  expenseTypes,
  categories,
  submitLabel,
}: {
  kind: MovementKind;
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  defaults: Record<string, string | number | null | undefined>;
  expenseTypes: ExpenseType[];
  categories: Category[];
  submitLabel: string;
}) {
  return (
    <ActionForm action={action} defaults={defaults} className="card space-y-4 p-5">
      <input type="hidden" name="kind" value={kind} />
      {defaults.id != null && <input type="hidden" name="id" value={String(defaults.id)} />}
      {defaults.idempotencyKey != null && <input type="hidden" name="idempotencyKey" value={String(defaults.idempotencyKey)} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="date" label={DATE_LABEL[kind]} type="date" required />
        <MoneyField name="amount" label="Valor" required />
      </div>
      <TextField
        name="description"
        label={kind === "pro_labore" ? "Descrição ou quem recebeu" : "Descrição"}
        required
        placeholder={kind === "entrada" ? "Ex.: Vendas do site — semana 1" : kind === "despesa" ? "Ex.: Aluguel do ateliê" : "Ex.: Nathan"}
      />
      {kind === "despesa" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="expenseTypeId"
            label="Tipo de despesa"
            required
            placeholder="Escolha…"
            options={expenseTypes.map((t) => ({ value: t.id, label: t.label }))}
          />
          <CategoryPicker categories={categories} />
        </div>
      )}
      {kind === "pro_labore" && (
        <TextField name="referenceMonth" label="Mês de referência (opcional)" type="month" hint="Mês a que o pró-labore se refere, se diferente da data do pagamento." />
      )}
      <div className="flex gap-2">
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </ActionForm>
  );
}
