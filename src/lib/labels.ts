import type { MovementKind, OrderStatus, PaymentMethod, ProductType, SalesChannel } from "@/db/schema";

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

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  sapato: "Sapato",
  cinto: "Cinto",
  carteira: "Carteira",
  mochila: "Mochila",
  mala_de_terno: "Mala de terno",
};

export const PRODUCT_TYPE_PLURAL: Record<ProductType, string> = {
  sapato: "Sapatos",
  cinto: "Cintos",
  carteira: "Carteiras",
  mochila: "Mochilas",
  mala_de_terno: "Malas de terno",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  entregue: "Comprado",
  em_andamento: "Em andamento",
  desejado: "Desejado (sem estoque)",
};

export const ORDER_STATUS_HINTS: Record<OrderStatus, string> = {
  entregue: "Já comprou e recebeu.",
  em_andamento: "Está comprando: pago, em produção ou a caminho.",
  desejado: "Pediu, mas não havia em estoque. Fica na lista de desejos.",
};

export const SALES_CHANNEL_LABELS: Record<SalesChannel, string> = {
  site: "Site",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  b2c: "B2C",
  outro: "Outro",
};
