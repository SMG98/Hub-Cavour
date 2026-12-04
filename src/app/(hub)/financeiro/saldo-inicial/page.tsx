import { clearBaselineAction, setBaselineAction } from "@/actions/financeiro";
import { ActionForm, MoneyField, SubmitButton, TextField } from "@/components/form";
import { PageHeader } from "@/components/ui";
import { getDb } from "@/db/client";
import { centsToInput } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { getBaseline } from "@/modules/financeiro/summary";

export const metadata = { title: "Saldo inicial" };

export default async function SaldoInicialPage() {
  const b = getBaseline(getDb());
  return (
    <div className="max-w-xl">
      <PageHeader
        title="Saldo inicial de caixa"
        back={{ href: "/financeiro", label: "Resumo" }}
        description="Informe quanto havia em caixa no início de uma data. Os saldos passam a ser calculados a partir dela. Sem saldo inicial, o caixa parte de zero antes da primeira movimentação."
      />
      <div className="card p-5">
        <ActionForm action={setBaselineAction} defaults={{ date: b?.date ?? todayISO().slice(0, 8) + "01", amount: b ? centsToInput(b.amountCents) : "" }}>
          <TextField name="date" label="Data de início" type="date" required hint="O saldo vale para o início deste dia." />
          <MoneyField name="amount" label="Saldo em caixa nesta data" required hint="Use “-” na frente para saldo negativo." />
          <SubmitButton>Salvar saldo inicial</SubmitButton>
        </ActionForm>
        {b && (
          <form action={clearBaselineAction} className="mt-4 border-t border-stone-100 pt-4">
            <button className="btn btn-ghost btn-sm">Remover saldo inicial</button>
          </form>
        )}
      </div>
    </div>
  );
}
