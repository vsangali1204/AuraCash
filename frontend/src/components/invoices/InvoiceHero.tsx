import { DollarSign } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { InvoiceStatusBadge } from "@/components/ui/InvoiceStatusBadge";
import {
  CREDIT_CARD_BRAND_LABELS,
  cn,
  daysUntil,
  dueLabel,
  formatCurrency,
  formatDate,
  formatMonthYear,
  invoiceOutstanding,
  invoiceSettled,
} from "@/lib/utils";
import type { CreditCard, Invoice } from "@/types";

interface InvoiceHeroProps {
  card: CreditCard;
  /** Fatura do mês exibido; null quando o cartão não tem fatura nele. */
  invoice: Invoice | null;
  ym: string;
  onPay: (invoice: Invoice) => void;
}

/** Tudo sobre a fatura aberta em um lugar só: valor, vencimento, pagamento e limite do cartão. */
export function InvoiceHero({ card, invoice, ym, onPay }: InvoiceHeroProps) {
  const outstanding = invoice ? invoiceOutstanding(invoice) : 0;
  const settled = invoice ? invoiceSettled(invoice) : 0;
  const canPay = !!invoice && invoice.status !== "paid" && outstanding > 0;
  const isPartial = canPay && settled > 0;
  const days = invoice ? daysUntil(invoice.dueDate) : 0;

  const used = card.totalLimit - card.availableLimit;
  const usedPct = card.totalLimit > 0 ? Math.min(100, Math.max(0, (used / card.totalLimit) * 100)) : 0;

  return (
    <section
      aria-label={`Fatura de ${formatMonthYear(ym)}`}
      className="overflow-hidden rounded-2xl border border-brand-soft/30 bg-gradient-to-br from-brand/35 via-brand/10 to-card shadow-elevated"
    >
      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="break-words text-base font-semibold leading-snug text-fg">{card.name}</h2>
            <p className="text-xs text-fg-secondary">
              {CREDIT_CARD_BRAND_LABELS[card.brand] ?? card.brand} · {formatMonthYear(ym)}
            </p>
          </div>
          {invoice && <InvoiceStatusBadge status={invoice.status} />}
        </div>

        {invoice ? (
          <>
            {/* Com pagamento parcial o que importa é quanto falta; o total vira detalhe */}
            <p className="mt-5 text-xs text-fg-secondary">{isPartial ? "Falta pagar" : "Total da fatura"}</p>
            <p className="font-display text-4xl font-bold tracking-tight text-fg">
              {formatCurrency(isPartial ? outstanding : invoice.totalAmount)}
            </p>
            {isPartial && (
              <p className="mt-1 text-xs text-fg-secondary">
                de {formatCurrency(invoice.totalAmount)} · {formatCurrency(invoice.paidAmount)} pago
              </p>
            )}
            {invoice.financedAmount > 0 && (
              <p className="mt-1 text-xs text-brand-soft">
                {formatCurrency(invoice.financedAmount)} parcelado nas próximas faturas
              </p>
            )}
            <p
              className={cn(
                "mt-1 text-sm font-medium",
                canPay && days <= 0 ? "text-negative" : canPay && days <= 3 ? "text-warning" : "text-fg-secondary"
              )}
            >
              {canPay ? `${dueLabel(invoice.dueDate)}, ${formatDate(invoice.dueDate)}` : `Vencimento ${formatDate(invoice.dueDate)}`}
            </p>
            {canPay && (
              <Button onClick={() => onPay(invoice)} className="mt-4 min-h-12 w-full">
                <DollarSign size={16} /> Pagar fatura
              </Button>
            )}
          </>
        ) : (
          <p className="py-8 text-center text-sm text-fg-secondary">Sem fatura neste mês.</p>
        )}
      </div>

      <div className="border-t border-line bg-canvas/40 px-4 py-3 sm:px-5">
        <div className="flex items-baseline justify-between gap-3 text-xs text-fg-secondary">
          <span>Limite disponível</span>
          <span className="text-right">
            <span className="font-semibold text-fg">{formatCurrency(card.availableLimit)}</span> de {formatCurrency(card.totalLimit)}
          </span>
        </div>
        <div
          role="meter"
          aria-label="Limite usado"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(usedPct)}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"
        >
          <div
            className={cn("h-1.5 rounded-full", usedPct > 90 ? "bg-negative" : usedPct > 70 ? "bg-warning" : "bg-brand-soft")}
            style={{ width: `${usedPct}%` }}
          />
        </div>
        <p className="mt-2 text-[11px] text-fg-secondary">
          Fecha dia {card.closingDay} · vence dia {card.dueDay}
        </p>
      </div>
    </section>
  );
}
