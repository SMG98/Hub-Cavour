"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { handle, intOrNull, money, optStr, str } from "@/lib/action-utils";
import { requireOwner } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import type { FormState } from "@/lib/form-state";
import { parseMoneyToCents, parseQuantityToMilli } from "@/lib/money";
import {
  createPayable,
  deletePayable,
  getPayableDetail,
  updatePayable,
  type PayableInput,
} from "@/modules/contas-a-pagar/payables";
import { getPayment, recordPayment, updatePayment, voidPayment } from "@/modules/contas-a-pagar/payments";

type RawLine = { description?: string; quantity?: string; unitPrice?: string };
type RawInst = { id?: number | string | null; dueDate?: string; amount?: string };

function parseJsonArray<T>(fd: FormData, key: string): T[] {
  try {
    const v = JSON.parse(str(fd, key) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    throw new DomainError("Envio inválido. Recarregue a página.");
  }
}

function payableInput(fd: FormData): PayableInput {
  const items = parseJsonArray<RawLine>(fd, "items").map((l) => ({
    description: String(l.description ?? ""),
    quantityMilli: parseQuantityToMilli(String(l.quantity ?? "")),
    unitPriceCents: parseMoneyToCents(String(l.unitPrice ?? "")),
  }));
  const installments = parseJsonArray<RawInst>(fd, "installments").map((i) => ({
    id: i.id ? Number(i.id) : null,
    dueDate: String(i.dueDate ?? ""),
    amountCents: parseMoneyToCents(String(i.amount ?? "")),
  }));
  return {
    supplierId: intOrNull(fd, "supplierId"),
    orderDate: str(fd, "orderDate"),
    paymentMethod: str(fd, "paymentMethod"),
    reference: optStr(fd, "reference"),
    notes: optStr(fd, "notes"),
    defaultExpenseTypeId: optStr(fd, "defaultExpenseTypeId"),
    defaultCategoryId: intOrNull(fd, "defaultCategoryId"),
    items,
    installments,
    idempotencyKey: optStr(fd, "idempotencyKey"),
  };
}

function firstOpenInstallment(payableId: number) {
  return getPayableDetail(getDb(), payableId, todayISO())?.installments.find((i) => i.outstandingCents > 0);
}

export async function createPayableAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  let id = 0;
  const state = await handle(fd, () => {
    id = createPayable(getDb(), payableInput(fd)).id;
  });
  if (id) {
    if (str(fd, "alreadyPaid") === "1") {
      const inst = firstOpenInstallment(id);
      if (inst) redirect(`/financeiro/contas-a-pagar/${id}/pagar?parcela=${inst.id}&quitar=1`);
    }
    redirect(`/financeiro/contas-a-pagar/${id}?salvo=1`);
  }
  return state;
}

export async function updatePayableAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Conta inválida." };
  const state = await handle(fd, () => updatePayable(getDb(), id, { ...payableInput(fd), idempotencyKey: null }));
  if (!state.error) redirect(`/financeiro/contas-a-pagar/${id}`);
  return state;
}

export async function deletePayableAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Conta inválida." };
  const state = await handle(fd, () => deletePayable(getDb(), id));
  if (!state.error) redirect("/financeiro/contas-a-pagar");
  return state;
}

function paymentFields(fd: FormData) {
  return {
    paidDate: str(fd, "paidDate"),
    amountCents: money(fd, "amount"),
    method: str(fd, "method"),
    expenseTypeId: optStr(fd, "expenseTypeId"),
    categoryId: intOrNull(fd, "categoryId"),
    newCategoryName: optStr(fd, "newCategoryName"),
    notes: optStr(fd, "notes"),
  };
}

export async function recordPaymentAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const installmentId = intOrNull(fd, "installmentId");
  const payableId = intOrNull(fd, "payableId");
  if (!installmentId || !payableId) return { error: "Parcela inválida." };
  let done = false;
  const state = await handle(fd, () => {
    recordPayment(getDb(), installmentId, str(fd, "idempotencyKey"), paymentFields(fd));
    done = true;
  });
  if (done) {
    if (str(fd, "quitar") === "1") {
      const next = firstOpenInstallment(payableId);
      if (next) redirect(`/financeiro/contas-a-pagar/${payableId}/pagar?parcela=${next.id}&quitar=1`);
    }
    redirect(`/financeiro/contas-a-pagar/${payableId}?pago=1`);
  }
  return state;
}

export async function updatePaymentAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Pagamento inválido." };
  const state = await handle(fd, () => updatePayment(getDb(), id, paymentFields(fd)));
  if (!state.error) redirect(`/financeiro/contas-a-pagar/${getPayment(getDb(), id)!.payableId}`);
  return state;
}

export async function voidPaymentAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Pagamento inválido." };
  const state = await handle(fd, () => voidPayment(getDb(), id));
  if (!state.error) redirect(`/financeiro/contas-a-pagar/${getPayment(getDb(), id)!.payableId}`);
  return state;
}
