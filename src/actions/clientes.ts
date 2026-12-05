"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { handle, intOrNull, optStr, str } from "@/lib/action-utils";
import { requireOwner } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import type { FormState } from "@/lib/form-state";
import { parseMoneyToCents } from "@/lib/money";
import { createCustomer, setCustomerArchived, updateCustomer } from "@/modules/clientes/customers";
import {
  createOrder,
  deleteOrder,
  getOrder,
  setOrderStatus,
  updateOrder,
  type OrderInput,
} from "@/modules/clientes/orders";

function customerFields(fd: FormData) {
  return {
    name: str(fd, "name"),
    birthDate: str(fd, "birthDate"),
    phone: str(fd, "phone"),
    email: str(fd, "email"),
    instagram: str(fd, "instagram"),
    address: str(fd, "address"),
    company: str(fd, "company"),
    notes: str(fd, "notes"),
  };
}

export async function createCustomerAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  let id = 0;
  const state = await handle(fd, () => {
    id = createCustomer(getDb(), customerFields(fd), todayISO());
  });
  if (id) redirect(str(fd, "next") === "pedido" ? `/clientes/pedidos/novo?cliente=${id}` : `/clientes/${id}`);
  return state;
}

export async function updateCustomerAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Cliente inválido." };
  const state = await handle(fd, () => updateCustomer(getDb(), id, customerFields(fd), todayISO()));
  if (!state.error) redirect(`/clientes/${id}`);
  return state;
}

export async function archiveCustomerAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Cliente inválido." };
  const state = await handle(fd, () => setCustomerArchived(getDb(), id, str(fd, "archived") === "1"));
  if (!state.error) redirect(`/clientes/${id}`);
  return state;
}

type RawItem = { variantId?: string; productType?: string; description?: string; quantity?: string; unitPrice?: string };

function orderInput(fd: FormData): OrderInput {
  let raw: RawItem[];
  try {
    const v = JSON.parse(str(fd, "items") || "[]");
    raw = Array.isArray(v) ? v : [];
  } catch {
    throw new DomainError("Envio inválido. Recarregue a página.");
  }
  return {
    customerId: intOrNull(fd, "customerId"),
    orderDate: str(fd, "orderDate"),
    status: str(fd, "status"),
    channel: optStr(fd, "channel"),
    notes: optStr(fd, "notes"),
    items: raw.map((r) => {
      const q = String(r.quantity ?? "").trim();
      const price = String(r.unitPrice ?? "").trim();
      const v = String(r.variantId ?? "").trim();
      return {
        variantId: v ? (/^\d+$/.test(v) ? Number(v) : NaN) : null,
        productType: String(r.productType ?? ""),
        description: String(r.description ?? ""),
        quantity: /^\d+$/.test(q) ? Number(q) : null,
        // Preço vazio = sem preço (permitido em desejos); texto inválido vira NaN e a regra acusa o erro.
        unitPriceCents: price ? (parseMoneyToCents(price) ?? NaN) : null,
      };
    }),
  };
}

export async function createOrderAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  let id = 0;
  const state = await handle(fd, () => {
    id = createOrder(getDb(), orderInput(fd));
  });
  if (id) redirect(`/clientes/pedidos/${id}?salvo=1`);
  return state;
}

export async function updateOrderAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Pedido inválido." };
  const state = await handle(fd, () => updateOrder(getDb(), id, orderInput(fd)));
  if (!state.error) redirect(`/clientes/pedidos/${id}`);
  return state;
}

export async function setOrderStatusAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Pedido inválido." };
  const state = await handle(fd, () => setOrderStatus(getDb(), id, str(fd, "status")));
  if (!state.error) redirect(`/clientes/pedidos/${id}`);
  return state;
}

export async function deleteOrderAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = intOrNull(fd, "id");
  if (!id) return { error: "Pedido inválido." };
  const customerId = getOrder(getDb(), id)?.customerId;
  const state = await handle(fd, () => deleteOrder(getDb(), id));
  if (!state.error) redirect(customerId ? `/clientes/${customerId}` : "/clientes");
  return state;
}
