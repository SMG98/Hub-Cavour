import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { recordPaymentAction } from "@/actions/contas-a-pagar";
import { PaymentForm } from "@/components/payment-form";
import { DateBR, Money, PageHeader, StatusBadge } from "@/components/ui";
import { getDb } from "@/db/client";
import { todayISO } from "@/lib/dates";
import { centsToInput } from "@/lib/money";
import { getPayableDetail } from "@/modules/contas-a-pagar/payables";
import { listCategories, listExpenseTypes } from "@/modules/financeiro/categories";

export const metadata = { title: "Registrar pagamento" };

export default async function PagarPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ parcela?: string; quitar?: string }> }) {
  const db = getDb();
  const today = todayISO();
  const p = getPayableDetail(db, Number((await params).id), today);
  if (!p) notFound();
  const sp = await searchParams;
  const inst = p.installments.find((i) => String(i.id) === sp.parcela) ?? p.installments.find((i) => i.outstandingCents > 0);
  const back = { href: `/financeiro/contas-a-pagar/${p.id}`, label: "Detalhes do pedido" };
  if (!inst || inst.outstandingCents <= 0) {
    return (
      <div className="max-w-2xl">
        <PageHeader title="Registrar pagamento" back={back} />
        <div className="alert-ok">Esta parcela já está quitada. <Link className="link" href={back.href}>Voltar ao pedido</Link></div>
      </div>
    );
  }
  const categories = listCategories(db);
  const defaultCategory = categories.some((c) => c.id === p.defaultCategoryId) ? p.defaultCategoryId : null;
  return (
    <div className="max-w-2xl">
      <PageHeader title="Registrar pagamento" back={back} />
      {sp.quitar === "1" && (
        <div className="alert-info mb-4">Pedido salvo. Registre agora o pagamento já feito{p.installments.length > 1 ? " de cada parcela" : ""}.</div>
      )}
      <div className="card mb-4 grid gap-2 p-4 text-sm sm:grid-cols-2">
        <div><span className="text-stone-500">Fornecedor:</span> {p.supplierName}</div>
        <div><span className="text-stone-500">Pedido:</span> <DateBR iso={p.orderDate} />{p.reference ? ` · ${p.reference}` : ""}</div>
        <div><span className="text-stone-500">Parcela:</span> {inst.number}/{p.installments.length}, vence <DateBR iso={inst.dueDate} /></div>
        <div className="flex items-center gap-2"><span className="text-stone-500">Situação:</span> <StatusBadge status={inst.status} overdue={inst.overdue} /></div>
        <div><span className="text-stone-500">Valor da parcela:</span> <Money cents={inst.amountCents} /></div>
        <div><span className="text-stone-500">Em aberto:</span> <strong><Money cents={inst.outstandingCents} /></strong></div>
      </div>
      {p.installments.filter((i) => i.outstandingCents > 0).length > 1 && (
        <nav className="mb-4 flex flex-wrap gap-2 text-sm" aria-label="Outras parcelas">
          {p.installments.filter((i) => i.outstandingCents > 0).map((i) => (
            <Link key={i.id} href={`?parcela=${i.id}${sp.quitar ? "&quitar=1" : ""}`} className={`btn btn-sm ${i.id === inst.id ? "btn-primary" : "btn-secondary"}`}>
              Parcela {i.number}
            </Link>
          ))}
        </nav>
      )}
      <PaymentForm
        key={inst.id}
        action={recordPaymentAction}
        hidden={{ installmentId: inst.id, payableId: p.id, idempotencyKey: randomUUID(), ...(sp.quitar === "1" ? { quitar: "1" } : {}) }}
        defaults={{
          paidDate: today,
          amount: centsToInput(inst.outstandingCents),
          method: p.paymentMethod,
          expenseTypeId: p.defaultExpenseTypeId,
          categoryId: defaultCategory,
        }}
        expenseTypes={listExpenseTypes(db)}
        categories={categories}
        submitLabel="Registrar pagamento"
      />
      <p className="mt-3 text-xs text-stone-500">O pagamento entra no fluxo de caixa como despesa na data informada.</p>
    </div>
  );
}
