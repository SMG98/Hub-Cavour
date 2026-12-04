import { createCustomerAction } from "@/actions/clientes";
import { CustomerForm } from "@/components/customer-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Novo cliente" };

export default function NovoClientePage() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="Novo cliente" back={{ href: "/clientes", label: "Clientes" }} />
      <CustomerForm action={createCustomerAction} submitLabel="Cadastrar cliente" showNext />
    </div>
  );
}
