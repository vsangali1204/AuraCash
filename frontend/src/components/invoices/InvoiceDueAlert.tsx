import { ChevronRight } from "lucide-react";

import { cn, daysUntil, dueLabel, formatCurrency, invoiceOutstanding } from "@/lib/utils";
import type { InvoiceWithCard } from "@/types";

/** A partir de quantos dias do vencimento a fatura vira destaque. */
const URGENT_DAYS = 3;

interface InvoiceDueAlertProps {
  invoices: InvoiceWithCard[];
  /** Fatura já aberta na página: não precisa de atalho para ela mesma. */
  currentInvoiceId?: string;
  onOpen: (invoice: InvoiceWithCard) => void;
}

/** Atalho para a fatura atrasada (ou prestes a vencer) mais urgente. */
export function InvoiceDueAlert({ invoices, currentInvoiceId, onOpen }: InvoiceDueAlertProps) {
  const urgent = invoices
    .filter(
      (inv) =>
        inv.id !== currentInvoiceId &&
        inv.status !== "paid" &&
        invoiceOutstanding(inv) > 0 &&
        daysUntil(inv.dueDate) <= URGENT_DAYS
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const first = urgent[0];
  if (!first) return null;
  const isLate = daysUntil(first.dueDate) <= 0;

  return (
    <button
      type="button"
      onClick={() => onOpen(first)}
      className={cn(
        "flex min-h-12 w-full items-center gap-2 rounded-xl px-3 py-2 text-left",
        isLate ? "bg-negative-muted" : "bg-warning-muted"
      )}
    >
      <span className="min-w-0 flex-1 text-xs text-fg-secondary">
        <span className="block truncate text-sm font-semibold text-fg">
          {first.creditCardName}: {formatCurrency(invoiceOutstanding(first))}
        </span>
        <span className={isLate ? "text-negative" : "text-warning"}>{dueLabel(first.dueDate)}</span>
        {urgent.length > 1 && ` · mais ${urgent.length - 1} para pagar`}
      </span>
      <span className="shrink-0 text-xs font-semibold text-fg">Ver fatura</span>
      <ChevronRight size={16} className="shrink-0 text-fg-secondary" />
    </button>
  );
}
