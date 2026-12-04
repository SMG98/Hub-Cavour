"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { handle, intOrNull, str } from "@/lib/action-utils";
import { requireOwner } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import { createSupplier, setSupplierArchived, updateSupplier } from "@/modules/fornecedores/suppliers";

function fields(fd: FormData) {
  return {
    name: str(fd, "name"),
    contactName: str(fd, "contactName"),
    phone: str(fd, "phone"),
    email: str(fd, "email"),
    notes: str(fd, "notes"),
  };
}

export async function createSupplierAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  let id = 0;
  const state = await handle(fd, () => {
    id = createSupplier(getDb(), fields(fd));
  });
  if (id) {
    const next = str(fd, "next");
    redirect(next === "conta" ? `/financeiro/contas-a-pagar/nova?fornecedor=${id}` : `/fornecedores/${id}`);
  }
  return state;
}

export async function updateSupplierAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Fornecedor inválido." };
  const state = await handle(fd, () => updateSupplier(getDb(), id, fields(fd)));
  if (!state.error) redirect(`/fornecedores/${id}`);
  return state;
}

export async function archiveSupplierAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Fornecedor inválido." };
  const state = await handle(fd, () => setSupplierArchived(getDb(), id, str(fd, "archived") === "1"));
  if (!state.error) redirect(`/fornecedores/${id}`);
  return state;
}
