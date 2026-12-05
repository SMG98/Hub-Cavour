"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { handle, intOrNull, money, optStr, str } from "@/lib/action-utils";
import { requireOwner } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import type { FormState } from "@/lib/form-state";
import { deletePhoto, removePhotoFiles, setCoverPhoto } from "@/modules/produtos/photos";
import { createProduct, deleteProduct, setProductArchived, updateProduct, type ProductInput } from "@/modules/produtos/products";
import { addStockMovement, deleteStockMovement } from "@/modules/produtos/stock";

type RawVariant = { id?: string | number; color?: string; size?: string; sku?: string; initialStock?: string };

function productInput(fd: FormData): ProductInput {
  let raw: RawVariant[];
  try {
    const v = JSON.parse(str(fd, "variants") || "[]");
    raw = Array.isArray(v) ? v : [];
  } catch {
    throw new DomainError("Envio inválido. Recarregue a página.");
  }
  const optMoney = (key: string) => (str(fd, key) ? (money(fd, key) ?? NaN) : null);
  const threshold = str(fd, "lowStockThreshold");
  return {
    category: str(fd, "category"),
    name: str(fd, "name"),
    sku: optStr(fd, "sku"),
    collection: optStr(fd, "collection"),
    material: optStr(fd, "material"),
    description: optStr(fd, "description"),
    supplierId: intOrNull(fd, "supplierId"),
    costCents: optMoney("cost"),
    priceCents: optMoney("price"),
    lowStockThreshold: threshold ? (/^\d+$/.test(threshold) ? Number(threshold) : NaN) : null,
    variants: raw.map((r) => {
      const s = String(r.initialStock ?? "").trim();
      return {
        id: r.id ? Number(r.id) : null,
        color: String(r.color ?? ""),
        size: String(r.size ?? ""),
        sku: String(r.sku ?? ""),
        initialStock: s ? (/^\d+$/.test(s) ? Number(s) : NaN) : null,
      };
    }),
  };
}

export async function createProductAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  let id = 0;
  const state = await handle(fd, () => {
    id = createProduct(getDb(), productInput(fd), todayISO());
  });
  if (id) redirect(`/produtos/${id}?novo=1`);
  return state;
}

export async function updateProductAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Produto inválido." };
  const state = await handle(fd, () => updateProduct(getDb(), id, productInput(fd), todayISO()));
  if (!state.error) redirect(`/produtos/${id}?salvo=1`);
  return state;
}

export async function archiveProductAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Produto inválido." };
  const state = await handle(fd, () => setProductArchived(getDb(), id, str(fd, "archived") === "1"));
  if (!state.error) redirect(`/produtos/${id}`);
  return state;
}

export async function deleteProductAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Produto inválido." };
  let files: string[] | null = null;
  const state = await handle(fd, () => {
    files = deleteProduct(getDb(), id);
  });
  if (files) {
    removePhotoFiles(files);
    redirect("/produtos");
  }
  return state;
}

export async function stockMovementAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const q = str(fd, "quantity");
  const state = await handle(fd, () => {
    addStockMovement(getDb(), {
      variantId: intOrNull(fd, "variantId"),
      kind: str(fd, "kind"),
      quantity: q ? (/^\d+$/.test(q) ? Number(q) : NaN) : null,
      date: str(fd, "date"),
      note: optStr(fd, "note"),
    });
    return { ok: "Movimentação registrada.", nonce: Date.now() };
  });
  if (!state.error) {
    revalidatePath("/produtos", "layout");
    const back = str(fd, "back");
    if (back.startsWith("/produtos")) redirect(back);
  }
  return state;
}

export async function deleteStockMovementAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Movimentação inválida." };
  const state = await handle(fd, () => deleteStockMovement(getDb(), id));
  if (!state.error) revalidatePath("/produtos", "layout");
  return state;
}

export async function setCoverPhotoAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Foto inválida." };
  const state = await handle(fd, () => {
    setCoverPhoto(getDb(), id);
  });
  if (!state.error) revalidatePath("/produtos", "layout");
  return state;
}

export async function deletePhotoAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Foto inválida." };
  const state = await handle(fd, () => {
    deletePhoto(getDb(), id);
  });
  if (!state.error) revalidatePath("/produtos", "layout");
  return state;
}
