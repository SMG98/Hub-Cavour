import { notFound } from "next/navigation";
import { updateSupplierAction } from "@/actions/fornecedores";
import { SupplierForm } from "@/components/supplier-form";
import { PageHeader } from "@/components/ui";
import { getDb } from "@/db/client";
import { getSupplier } from "@/modules/fornecedores/suppliers";

export const metadata = { title: "Editar fornecedor" };

export default async function EditarFornecedorPage({ params }: { params: Promise<{ id: string }> }) {
  const s = getSupplier(getDb(), Number((await params).id));
  if (!s) notFound();
  return (
    <div className="max-w-2xl">
      <PageHeader title={`Editar ${s.name}`} back={{ href: `/fornecedores/${s.id}`, label: s.name }} />
      <SupplierForm action={updateSupplierAction} defaults={s} submitLabel="Salvar alterações" />
    </div>
  );
}
