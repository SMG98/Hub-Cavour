import Link from "next/link";
import { notFound } from "next/navigation";
import { updatePaymentAction, voidPaymentAction } from "@/actions/contas-a-pagar";
import { ConfirmAction } from "@/components/form";
import { PaymentForm } from "@/components/payment-form";
import { DateBR, Money, PageHeader, TableWrap } from "@/components/ui";
import { getDb } from "@/db/client";
import { formatDateBR, todayISO } from "@/lib/dates";
import { PAYMENT_METHOD_LABELS } from "@/lib/labels";
import { centsToInput } from "@/lib/money";
import { getInstallment } from "@/modules/contas-a-pagar/payables";
import { getPayment, listRevisions } from "@/modules/contas-a-pagar/payments";
import { getCategory, listCategories, listExpenseTypes } from "@/modules/financeiro/categories";
import type { PaymentMethod } from "@/db/schema";

export const metadata = { title: "Pagamento" };

const ACTION_LABEL = { created: "Registrado", updated: "Corrigido", voided: "Estornado" } as const;

export default async function PagamentoPage({ params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  const p = getPayment(db, Number((await params).id));
  if (!p) notFound();
  const inst = getInstallment(db, p.installmentId, todayISO())!;
  const revisions = listRevisions(db, p.id);
  const types = listExpenseTypes(db);
  const categories = listCategories(db, { includeArchived: true }).filter((c) => !c.archivedAt || c.id === p.categoryId);
  const back = { href: `/financeiro/contas-a-pagar/${p.payableId}`, label: "Detalhes do pedido" };

  return (
    <div className="max-w-2xl">
      <PageHeader
        title={p.voidedAt ? "Pagamento estornado" : "Corrigir pagamento"}
        back={back}
        description={<>{p.supplierName} · pedido nº {p.payableId}, parcela {p.installmentNumber} · valor da parcela <Money cents={inst.amountCents} />, em aberto <Money cents={inst.outstandingCents} /></>}
      />
      {p.voidedAt ? (
        <div className="alert-info">Estornado em {formatDateBR(p.voidedAt.slice(0, 10))}. Este pagamento não conta no caixa nem no saldo da parcela.</div>
      ) : (
        <>
          <p className="mb-4 text-sm text-stone-600">A correção atualiza o pagamento, a despesa no fluxo de caixa e o saldo da parcela ao mesmo tempo. A versão anterior fica no histórico abaixo.</p>
          <PaymentForm
            action={updatePaymentAction}
            hidden={{ id: p.id }}
            defaults={{ paidDate: p.paidDate, amount: centsToInput(p.amountCents), method: p.method, expenseTypeId: p.expenseTypeId, categoryId: p.categoryId, notes: p.notes }}
            expenseTypes={types}
            categories={categories}
            submitLabel="Salvar correção"
          />
          <div className="mt-6 flex items-center justify-between">
            <Link href={back.href} className="btn btn-ghost">Voltar</Link>
            <ConfirmAction action={voidPaymentAction} fields={{ id: p.id }} label="Estornar pagamento" confirmLabel="Confirmar estorno" variant="danger" />
          </div>
        </>
      )}

      <h2 className="mt-8 mb-3 font-display text-2xl font-semibold text-ink-900">Histórico</h2>
      <TableWrap>
        <table className="table">
          <thead><tr><th>Quando</th><th>Ação</th><th>Data pgto.</th><th className="num">Valor</th><th>Forma</th><th>Classificação</th></tr></thead>
          <tbody>
            {revisions.map((r) => {
              const d = r.data as { paid_date: string; amount_cents: number; method: PaymentMethod; expense_type_id: string; category_id: number };
              return (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{new Date(r.createdAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}</td>
                  <td>{ACTION_LABEL[r.action]}</td>
                  <td><DateBR iso={d.paid_date} /></td>
                  <td className="num"><Money cents={d.amount_cents} /></td>
                  <td>{PAYMENT_METHOD_LABELS[d.method]}</td>
                  <td>{types.find((t) => t.id === d.expense_type_id)?.label} · {getCategory(db, d.category_id)?.name}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableWrap>
    </div>
  );
}
