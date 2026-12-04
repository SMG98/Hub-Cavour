import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { updateMovementAction, voidMovementAction } from "@/actions/financeiro";
import { ConfirmAction } from "@/components/form";
import { MovementForm } from "@/components/movement-form";
import { PageHeader } from "@/components/ui";
import { getDb } from "@/db/client";
import { KIND_LABELS } from "@/lib/labels";
import { centsToInput } from "@/lib/money";
import { listCategories, listExpenseTypes } from "@/modules/financeiro/categories";
import { getMovement } from "@/modules/financeiro/ledger";

export const metadata = { title: "Editar lançamento" };

export default async function EditarLancamentoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  const m = getMovement(db, Number(id));
  if (!m) notFound();
  if (m.supplierPaymentId) redirect(`/financeiro/contas-a-pagar/pagamentos/${m.supplierPaymentId}`);
  const categories = listCategories(db, { includeArchived: true }).filter((c) => !c.archivedAt || c.id === m.categoryId);
  return (
    <div className="max-w-2xl">
      <PageHeader
        title={`Editar ${KIND_LABELS[m.kind].toLowerCase()}`}
        back={m.kind === "pro_labore" ? { href: "/financeiro/pro-labore", label: "Pró-labore" } : { href: "/financeiro/fluxo-de-caixa", label: "Fluxo de caixa" }}
      />
      <MovementForm
        kind={m.kind}
        action={updateMovementAction}
        defaults={{
          id: m.id,
          date: m.date,
          amount: centsToInput(m.amountCents),
          description: m.description,
          expenseTypeId: m.expenseTypeId,
          categoryId: m.categoryId,
          referenceMonth: m.referenceMonth,
        }}
        expenseTypes={listExpenseTypes(db)}
        categories={categories}
        submitLabel="Salvar alterações"
      />
      <div className="mt-6 flex items-center justify-between">
        <Link href="/financeiro/fluxo-de-caixa" className="btn btn-ghost">Voltar</Link>
        <ConfirmAction action={voidMovementAction} fields={{ id: m.id }} label="Excluir lançamento" confirmLabel="Confirmar exclusão" variant="danger" />
      </div>
    </div>
  );
}
