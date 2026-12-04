import { createSupplierAction } from "@/actions/fornecedores";
import { SupplierForm } from "@/components/supplier-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Novo fornecedor" };

export default function NovoFornecedorPage() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="Novo fornecedor" back={{ href: "/fornecedores", label: "Fornecedores" }} />
      <SupplierForm action={createSupplierAction} submitLabel="Cadastrar fornecedor" showNext />
    </div>
  );
}
