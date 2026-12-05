import { notFound } from "next/navigation";
import { updateProductAction } from "@/actions/produtos";
import { ProductForm } from "@/components/product-form";
import { PageHeader } from "@/components/ui";
import { getDb } from "@/db/client";
import { PRODUCT_TYPES, type ProductType } from "@/db/schema";
import { centsToInput } from "@/lib/money";
import { listActiveSuppliers } from "@/modules/fornecedores/suppliers";
import { getProduct, nextSku } from "@/modules/produtos/products";

export const metadata = { title: "Editar produto" };

export default async function EditarProdutoPage({ params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const p = getProduct(db, Number((await params).id));
  if (!p) notFound();
  const suppliers = listActiveSuppliers(db);
  // Fornecedor arquivado continua escolhível no próprio produto.
  if (p.supplierId && !suppliers.some((s) => s.id === p.supplierId)) suppliers.unshift({ id: p.supplierId, name: `${p.supplierName} (arquivado)` });
  const skuSuggestions = Object.fromEntries(PRODUCT_TYPES.map((c) => [c, nextSku(db, c)])) as Record<ProductType, string>;
  return (
    <div className="max-w-5xl">
      <PageHeader title={`Editar ${p.name}`} back={{ href: `/produtos/${p.id}`, label: p.name }} />
      <ProductForm
        action={updateProductAction}
        suppliers={suppliers}
        skuSuggestions={skuSuggestions}
        isEdit
        initial={{
          id: p.id,
          category: p.category,
          name: p.name,
          sku: p.sku,
          collection: p.collection ?? "",
          material: p.material ?? "",
          description: p.description ?? "",
          supplierId: p.supplierId ? String(p.supplierId) : "",
          cost: centsToInput(p.costCents),
          price: centsToInput(p.priceCents),
          lowStockThreshold: String(p.lowStockThreshold),
          variants: p.variants.map((v) => ({ id: v.id, color: v.color ?? "", size: v.size ?? "", sku: v.sku ?? "", initialStock: "", stock: v.stock })),
        }}
      />
    </div>
  );
}
