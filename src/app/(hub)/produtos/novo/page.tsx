import { createProductAction } from "@/actions/produtos";
import { ProductForm } from "@/components/product-form";
import { PageHeader } from "@/components/ui";
import { getDb } from "@/db/client";
import { PRODUCT_TYPES, type ProductType } from "@/db/schema";
import { listActiveSuppliers } from "@/modules/fornecedores/suppliers";
import { nextSku } from "@/modules/produtos/products";

export const metadata = { title: "Novo produto" };

export default async function NovoProdutoPage({ searchParams }: { searchParams: Promise<{ categoria?: string }> }) {
  const sp = await searchParams;
  const db = getDb();
  const skuSuggestions = Object.fromEntries(PRODUCT_TYPES.map((c) => [c, nextSku(db, c)])) as Record<ProductType, string>;
  const category = PRODUCT_TYPES.includes(sp.categoria as ProductType) ? sp.categoria! : "sapato";
  return (
    <div className="max-w-5xl">
      <PageHeader title="Novo produto" back={{ href: "/produtos", label: "Produtos" }} />
      <ProductForm
        action={createProductAction}
        suppliers={listActiveSuppliers(db)}
        skuSuggestions={skuSuggestions}
        initial={{
          category,
          name: "",
          sku: "",
          collection: "",
          material: "",
          description: "",
          supplierId: "",
          cost: "",
          price: "",
          lowStockThreshold: "1",
          variants: [],
        }}
      />
    </div>
  );
}
