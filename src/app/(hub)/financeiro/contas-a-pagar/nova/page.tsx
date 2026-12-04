import Link from "next/link";
import { randomUUID } from "node:crypto";
import { createPayableAction } from "@/actions/contas-a-pagar";
import { PayableForm } from "@/components/payable-form";
import { EmptyState, PageHeader } from "@/components/ui";
import { getDb } from "@/db/client";
import { todayISO } from "@/lib/dates";
import { listCategories, listExpenseTypes } from "@/modules/financeiro/categories";
import { listActiveSuppliers } from "@/modules/fornecedores/suppliers";

export const metadata = { title: "Nova conta a pagar" };

export default async function NovaContaPage({ searchParams }: { searchParams: Promise<{ fornecedor?: string }> }) {
  const { fornecedor } = await searchParams;
  const db = getDb();
  const suppliers = listActiveSuppliers(db);
  const preselected = suppliers.some((s) => String(s.id) === fornecedor) ? fornecedor! : "";
  return (
    <div className="max-w-4xl">
      <PageHeader title="Nova conta a pagar" back={{ href: "/financeiro/contas-a-pagar", label: "Contas a pagar" }} description="Pedido ou dívida com fornecedor. Para uma dívida já existente, use uma linha só com o valor total." />
      {suppliers.length === 0 ? (
        <EmptyState
          title="Cadastre um fornecedor primeiro."
          description="Toda conta a pagar fica ligada a um fornecedor do diretório."
          action={<Link href="/fornecedores/novo" className="btn btn-primary">Cadastrar fornecedor</Link>}
        />
      ) : (
        <PayableForm
          action={createPayableAction}
          suppliers={suppliers}
          expenseTypes={listExpenseTypes(db)}
          categories={listCategories(db)}
          initial={{
            supplierId: preselected,
            orderDate: todayISO(),
            paymentMethod: "",
            reference: "",
            notes: "",
            defaultExpenseTypeId: "",
            defaultCategoryId: "",
            items: [],
            installments: [],
            idempotencyKey: randomUUID(),
          }}
        />
      )}
    </div>
  );
}
