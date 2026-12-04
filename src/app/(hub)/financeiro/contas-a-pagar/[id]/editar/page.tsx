import { notFound } from "next/navigation";
import { updatePayableAction } from "@/actions/contas-a-pagar";
import { PayableForm } from "@/components/payable-form";
import { PageHeader } from "@/components/ui";
import { getDb } from "@/db/client";
import { todayISO } from "@/lib/dates";
import { centsToInput, quantityToInput } from "@/lib/money";
import { getPayableDetail } from "@/modules/contas-a-pagar/payables";
import { listCategories, listExpenseTypes } from "@/modules/financeiro/categories";
import { listActiveSuppliers } from "@/modules/fornecedores/suppliers";

export const metadata = { title: "Editar conta a pagar" };

export default async function EditarContaPage({ params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const p = getPayableDetail(db, Number((await params).id), todayISO());
  if (!p) notFound();
  const suppliers = listActiveSuppliers(db);
  if (!suppliers.some((s) => s.id === p.supplierId)) suppliers.unshift({ id: p.supplierId, name: `${p.supplierName} (arquivado)` });
  const categories = listCategories(db, { includeArchived: true }).filter((c) => !c.archivedAt || c.id === p.defaultCategoryId);
  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Editar conta a pagar"
        back={{ href: `/financeiro/contas-a-pagar/${p.id}`, label: "Detalhes do pedido" }}
        description={p.hasPayments ? "Este pedido tem pagamentos: parcelas pagas não podem ser removidas nem ficar abaixo do valor já pago." : undefined}
      />
      <PayableForm
        isEdit
        action={updatePayableAction}
        suppliers={suppliers}
        expenseTypes={listExpenseTypes(db)}
        categories={categories}
        initial={{
          id: p.id,
          supplierId: String(p.supplierId),
          orderDate: p.orderDate,
          paymentMethod: p.paymentMethod,
          reference: p.reference ?? "",
          notes: p.notes ?? "",
          defaultExpenseTypeId: p.defaultExpenseTypeId ?? "",
          defaultCategoryId: p.defaultCategoryId ? String(p.defaultCategoryId) : "",
          items: p.items.map((i) => ({ description: i.description, quantity: quantityToInput(i.quantityMilli), unitPrice: centsToInput(i.unitPriceCents) })),
          installments: p.installments.map((i) => ({ id: i.id, dueDate: i.dueDate, amount: centsToInput(i.amountCents), paidCents: i.paidCents })),
        }}
      />
    </div>
  );
}
