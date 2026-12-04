import type { MovementKind, PaymentMethod } from "@/db/schema";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: "PIX",
  boleto: "Boleto",
  transferencia: "Transferência",
  cartao: "Cartão",
  dinheiro: "Dinheiro",
  outra: "Outra forma",
};

export const KIND_LABELS: Record<MovementKind, string> = {
  entrada: "Entrada",
  despesa: "Despesa",
  pro_labore: "Pró-labore",
};

export type InstallmentStatus = "a_pagar" | "parcial" | "pago";

export const STATUS_LABELS: Record<InstallmentStatus | "vencido", string> = {
  a_pagar: "A pagar",
  parcial: "Parcialmente pago",
  pago: "Pago",
  vencido: "Vencido",
};
