import { notFound } from "next/navigation";
import { updateCustomerAction } from "@/actions/clientes";
import { CustomerForm } from "@/components/customer-form";
import { PageHeader } from "@/components/ui";
import { getDb } from "@/db/client";
import { getCustomer } from "@/modules/clientes/customers";

export const metadata = { title: "Editar cliente" };

export default async function EditarClientePage({ params }: { params: Promise<{ id: string }> }) {
  const c = getCustomer(getDb(), Number((await params).id));
  if (!c) notFound();
  return (
    <div className="max-w-2xl">
      <PageHeader title={`Editar ${c.name}`} back={{ href: `/clientes/${c.id}`, label: c.name }} />
      <CustomerForm action={updateCustomerAction} defaults={c} submitLabel="Salvar alterações" />
    </div>
  );
}
