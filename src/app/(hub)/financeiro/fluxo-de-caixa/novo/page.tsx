import { randomUUID } from "node:crypto";
import { createMovementAction } from "@/actions/financeiro";
import { MovementForm } from "@/components/movement-form";
import { PageHeader } from "@/components/ui";
import { getDb } from "@/db/client";
import { MOVEMENT_KINDS, type MovementKind } from "@/db/schema";
import { todayISO } from "@/lib/dates";
import { listCategories, listExpenseTypes } from "@/modules/financeiro/categories";

export const metadata = { title: "Novo lançamento" };

const TITLES: Record<MovementKind, string> = {
  entrada: "Nova entrada",
  despesa: "Nova despesa",
  pro_labore: "Registrar pró-labore",
};

export default async function NovoLancamentoPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  const kind: MovementKind = MOVEMENT_KINDS.includes(tipo as MovementKind) ? (tipo as MovementKind) : "entrada";
  const db = getDb();
  return (
    <div className="max-w-2xl">
      <PageHeader
        title={TITLES[kind]}
        back={kind === "pro_labore" ? { href: "/financeiro/pro-labore", label: "Pró-labore" } : { href: "/financeiro/fluxo-de-caixa", label: "Fluxo de caixa" }}
        description={kind === "despesa" ? "Pagamentos a fornecedores com pedido registrado entram por Contas a pagar → Registrar pagamento." : undefined}
      />
      <MovementForm
        kind={kind}
        action={createMovementAction}
        defaults={{ date: todayISO(), idempotencyKey: randomUUID() }}
        expenseTypes={listExpenseTypes(db)}
        categories={listCategories(db)}
        submitLabel="Salvar"
      />
    </div>
  );
}
