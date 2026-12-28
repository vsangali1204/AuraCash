import { useState } from "react";
import { ChevronDown } from "lucide-react";

import { cn, formatCurrency, formatMonthYear, INVOICE_STATUS_LABELS, invoiceOutstanding, roundMoney } from "@/lib/utils";
import type { CreditCard, InvoiceWithCard } from "@/types";

interface AllCardsSummaryProps {
  cards: CreditCard[];
  invoices: InvoiceWithCard[];
  /** Mês (YYYY-MM) da fatura exibida na página. */
  ym: string;
  selectedCardId?: string;
  monthSummary: { receivable: number; personal: number } | null;
  onSelect: (cardId: string) => void;
}

/** Todos os cartões no mês, em uma lista. Começa fechado: mostra só o total. */
export function AllCardsSummary({ cards, invoices, ym, selectedCardId, monthSummary, onSelect }: AllCardsSummaryProps) {
  const [open, setOpen] = useState(false);
  const inMonth = invoices.filter((inv) => inv.referenceMonth.startsWith(ym));
  const billed = roundMoney(inMonth.reduce((sum, inv) => sum + inv.totalAmount, 0));
  const totalOpen = roundMoney(
    invoices.reduce((sum, inv) => (inv.status === "paid" ? sum : sum + Math.max(0, invoiceOutstanding(inv))), 0)
  );

  const totals = [
    { label: "A receber no mês", value: monthSummary?.receivable, color: "text-warning" },
    { label: "Só meu no mês", value: monthSummary?.personal, color: "text-fg" },
    { label: "Em aberto, todos os meses", value: totalOpen, color: "text-fg" },
  ];

  return (
    <section aria-label="Todos os cartões" className="overflow-hidden rounded-2xl border border-line bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="todos-os-cartoes"
        className="flex min-h-14 w-full items-center gap-3 px-4 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-fg">Todos os cartões</span>
          <span className="block text-xs text-fg-secondary">{formatMonthYear(ym)}</span>
        </span>
        <span className="shrink-0 text-base font-bold text-fg">{formatCurrency(billed)}</span>
        <ChevronDown size={16} className={cn("shrink-0 text-fg-muted transition-transform", open && "rotate-180")} />
      </button>

      <div id="todos-os-cartoes" hidden={!open}>
        <ul className="divide-y divide-line/60 border-t border-line">
          {cards.map((card) => {
            const inv = inMonth.find((i) => i.creditCardId === card.id);
            return (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => onSelect(card.id)}
                  aria-current={card.id === selectedCardId ? "true" : undefined}
                  className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-hover/40"
                >
                  <span className="min-w-0 flex-1 truncate text-sm text-fg-secondary">{card.name}</span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold text-fg">{inv ? formatCurrency(inv.totalAmount) : "—"}</span>
                    <span className="block text-[11px] text-fg-muted">
                      {inv ? INVOICE_STATUS_LABELS[inv.status] ?? inv.status : "Sem fatura"}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <dl className="space-y-1.5 border-t border-line bg-canvas/40 px-4 py-3 text-xs">
          {totals.map((t) => (
            <div key={t.label} className="flex justify-between gap-3">
              <dt className="text-fg-secondary">{t.label}</dt>
              <dd className={cn("font-semibold", t.color)}>{t.value === undefined ? "—" : formatCurrency(t.value)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
