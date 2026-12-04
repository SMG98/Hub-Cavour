"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { MOVEMENT_KINDS, type MovementKind } from "@/db/schema";
import { handle, intOrNull, money, optStr, str } from "@/lib/action-utils";
import { requireOwner } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import type { FormState } from "@/lib/form-state";
import { parseMoneyToCents } from "@/lib/money";
import { createCategory, renameCategory, setCategoryArchived } from "@/modules/financeiro/categories";
import { createMovement, getMovement, updateMovement, voidMovement } from "@/modules/financeiro/ledger";
import { setBaseline } from "@/modules/financeiro/summary";

function listUrlFor(kind: MovementKind, date: string) {
  const mes = date.slice(0, 7);
  return kind === "pro_labore" ? `/financeiro/pro-labore?mes=${mes}` : `/financeiro/fluxo-de-caixa?mes=${mes}`;
}

function movementFields(fd: FormData) {
  return {
    date: str(fd, "date"),
    amountCents: money(fd, "amount"),
    description: optStr(fd, "description"),
    expenseTypeId: optStr(fd, "expenseTypeId"),
    categoryId: intOrNull(fd, "categoryId"),
    newCategoryName: optStr(fd, "newCategoryName"),
    referenceMonth: optStr(fd, "referenceMonth"),
  };
}

export async function createMovementAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const kind = str(fd, "kind") as MovementKind;
  if (!MOVEMENT_KINDS.includes(kind)) return { error: "Tipo de lançamento inválido." };
  let target = "";
  const state = await handle(fd, () => {
    const input = { kind, ...movementFields(fd), idempotencyKey: optStr(fd, "idempotencyKey") };
    createMovement(getDb(), input);
    target = listUrlFor(kind, input.date);
  });
  if (target) redirect(target);
  return state;
}

export async function updateMovementAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Lançamento inválido." };
  let target = "";
  const state = await handle(fd, () => {
    const fields = movementFields(fd);
    updateMovement(getDb(), id, fields);
    target = listUrlFor(getMovement(getDb(), id)!.kind, fields.date);
  });
  if (target) redirect(target);
  return state;
}

export async function voidMovementAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Lançamento inválido." };
  const m = getMovement(getDb(), id);
  const state = await handle(fd, () => voidMovement(getDb(), id));
  if (!state.error && m) redirect(listUrlFor(m.kind, m.date));
  return state;
}

export async function setBaselineAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const state = await handle(fd, () => {
    const raw = str(fd, "amount");
    const negative = raw.startsWith("-");
    const cents = parseMoneyToCents(negative ? raw.slice(1) : raw);
    if (cents == null) throw new DomainError("Informe o saldo inicial.", { amount: "Informe o saldo (ex.: 1.000,00)." });
    setBaseline(getDb(), { date: str(fd, "date"), amountCents: negative ? -cents : cents });
  });
  if (!state.error) redirect("/financeiro");
  return state;
}

export async function clearBaselineAction(): Promise<void> {
  await requireOwner();
  setBaseline(getDb(), null);
  redirect("/financeiro");
}

export async function createCategoryAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  revalidatePath("/financeiro/categorias");
  return handle(fd, () => {
    const c = createCategory(getDb(), str(fd, "name"));
    return { ok: `Categoria “${c.name}” criada.`, nonce: Date.now() };
  });
}

export async function renameCategoryAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Categoria inválida." };
  revalidatePath("/financeiro/categorias");
  return handle(fd, () => {
    renameCategory(getDb(), id, str(fd, "name"));
    return { ok: "Nome atualizado.", nonce: Date.now() };
  });
}

export async function archiveCategoryAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Categoria inválida." };
  revalidatePath("/financeiro/categorias");
  return handle(fd, () => {
    setCategoryArchived(getDb(), id, str(fd, "archived") === "1");
    return { nonce: Date.now() };
  });
}
