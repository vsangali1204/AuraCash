import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: { classGroups: { shadow: [{ shadow: ["elevated", "pop", "glow"] }] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Quanto da fatura já foi quitado: dinheiro pago + a parte parcelada para as
 *  faturas seguintes. */
export function invoiceSettled(inv: { paidAmount: number; financedAmount?: number }): number {
  return roundMoney(inv.paidAmount + (inv.financedAmount ?? 0));
}

/** Saldo ainda em aberto da fatura. A parte parcelada não conta como dívida
 *  desta fatura — ela já virou parcela nas faturas seguintes. */
export function invoiceOutstanding(
  inv: { totalAmount: number; paidAmount: number; financedAmount?: number }
): number {
  return roundMoney(inv.totalAmount - invoiceSettled(inv));
}

export function formatDate(dateStr: string): string {
  const [year, month, day] = dateStr.split("-");
  return `${day}/${month}/${year}`;
}

export function formatMonthYear(dateStr: string): string {
  const [year, month] = dateStr.split("-");
  const months = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  return `${months[parseInt(month) - 1]}/${year}`;
}

export function todayISO() {
  // Usa a data local (não UTC) para evitar problemas com fusos negativos
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Dias de hoje (data local) até uma data ISO; negativo quando já passou. */
export function daysUntil(dateStr: string): number {
  return Math.round((Date.parse(dateStr) - Date.parse(todayISO())) / 86_400_000);
}

/** "Vence em 3 dias", "Vence hoje", "Venceu há 1 dia"... */
export function dueLabel(dueDate: string): string {
  const days = daysUntil(dueDate);
  if (days === 0) return "Vence hoje";
  if (days === 1) return "Vence amanhã";
  if (days > 0) return `Vence em ${days} dias`;
  return `Venceu há ${-days} dia${days === -1 ? "" : "s"}`;
}

/** Fatura (YYYY-MM-01) que recebe uma compra no cartão — espelha
 * get_first_invoice_month do backend: a partir do dia de fechamento vai para a seguinte. */
export function firstInvoiceMonth(purchaseDate: string, closingDay: number): string {
  const month = `${purchaseDate.slice(0, 7)}-01`;
  return Number(purchaseDate.slice(8, 10)) < closingDay ? month : addMonths(month, 1);
}

/** Soma N meses a uma data ISO (YYYY-MM-DD), preservando o dia (com clamp no último dia do mês de destino). */
export function addMonths(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const maxDay = new Date(year, month + 1, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(month + 1)}-${pad(Math.min(d, maxDay))}`;
}

export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  checking: "Conta Corrente",
  savings: "Poupança",
  digital: "Carteira Digital",
  cash: "Dinheiro",
};

export const CATEGORY_TYPE_LABELS: Record<string, string> = {
  income: "Receita",
  expense: "Despesa",
  both: "Ambos",
};

export const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  income: "Receita",
  expense: "Despesa",
  transfer: "Transferência",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  debit: "Débito",
  pix: "PIX",
  cash: "Dinheiro",
  transfer: "Transferência",
  credit: "Crédito",
};

export const CREDIT_CARD_BRAND_LABELS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  elo: "Elo",
  amex: "American Express",
  hipercard: "Hipercard",
  other: "Outro",
};

export const INVOICE_STATUS_LABELS: Record<string, string> = {
  open: "Aberta",
  closed: "Fechada",
  paid: "Paga",
  partial: "Paga Parcial",
};

export const RECEIPT_STATUS_LABELS: Record<string, string> = {
  pending: "Pendente",
  partial: "Parcial",
  received: "Recebido",
};

export const RECURRENCE_TYPE_LABELS: Record<string, string> = {
  income: "Receita",
  expense: "Despesa",
};

export function invoiceStatusColor(status: string): string {
  return {
    open: "text-info",
    closed: "text-warning",
    paid: "text-positive",
    partial: "text-brand-soft",
  }[status] ?? "text-fg-muted";
}
