import { useMemo, useState, type ReactNode } from "react";
import { AlertCircle, Calendar, ChevronDown, Clock, DollarSign, type LucideIcon } from "lucide-react";

import { cn, daysUntil, dueLabel, formatCurrency, formatDate, formatMonthYear, invoiceOutstanding, invoiceSettled, roundMoney } from "@/lib/utils";
import type { InvoiceWithCard } from "@/types";

/** A partir de quantos dias do vencimento a fatura vira destaque. */
const URGENT_DAYS = 3;

/** Faturas com saldo em aberto, da que vence primeiro para a última. */
function unpaidByDueDate(invoices: InvoiceWithCard[]) {
  return invoices
    .filter((inv) => inv.status !== "paid" && invoiceOutstanding(inv) > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

interface MetricProps {
  icon: LucideIcon;
  tone: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

function Metric({ icon: Icon, tone, aside, className, children }: MetricProps) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-card p-3 sm:p-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <div className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", tone)}>
          <Icon size={14} />
        </div>
        {aside && <span className="truncate text-[11px] text-fg-secondary">{aside}</span>}
      </div>
      {children}
    </div>
  );
}

interface InvoicesSummaryProps {
  invoices: InvoiceWithCard[];
  /** Mês (YYYY-MM) da fatura exibida na página. */
  selectedYm: string;
  monthSummary: { receivable: number; personal: number } | null;
}

/** Números de todos os cartões. No celular começa recolhido em uma linha, para
 *  a fatura selecionada aparecer sem precisar rolar a tela. */
export function InvoicesSummary({ invoices, selectedYm, monthSummary }: InvoicesSummaryProps) {
  const [expanded, setExpanded] = useState(false);

  const { unpaid, totalOpen, cardsCount } = useMemo(() => {
    const list = unpaidByDueDate(invoices);
    return {
      unpaid: list,
      totalOpen: roundMoney(list.reduce((sum, inv) => sum + invoiceOutstanding(inv), 0)),
      cardsCount: new Set(list.map((inv) => inv.creditCardId)).size,
    };
  }, [invoices]);

  const nextDue = unpaid[0] ?? null;
  const diff = nextDue ? daysUntil(nextDue.dueDate) : null;
  const isLate = diff !== null && diff <= 0;
  const isUrgent = diff !== null && diff > 0 && diff <= URGENT_DAYS;

  const monthInvoices = invoices.filter((inv) => inv.referenceMonth.startsWith(selectedYm));
  const billed = roundMoney(monthInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0));
  const settled = roundMoney(monthInvoices.reduce((sum, inv) => sum + invoiceSettled(inv), 0));
  const allPaid = monthInvoices.length > 0 && monthInvoices.every((inv) => inv.status === "paid");
  const pct = allPaid ? 100 : billed > 0 ? Math.min(100, (settled / billed) * 100) : 0;

  return (
    <section aria-label="Resumo de todos os cartões" className="space-y-2">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-controls="resumo-faturas"
        className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-card px-3 text-left sm:hidden"
      >
        <span className="min-w-0 flex-1 text-xs text-fg-secondary">Em aberto, todos os cartões</span>
        <span className="shrink-0 text-sm font-bold text-info">{formatCurrency(totalOpen)}</span>
        <ChevronDown size={16} className={cn("shrink-0 text-fg-muted transition-transform", expanded && "rotate-180")} />
      </button>

      <div
        id="resumo-faturas"
        className={cn("grid-cols-2 gap-2 sm:grid sm:gap-3 lg:grid-cols-4", expanded ? "grid" : "hidden")}
      >
        {/* No celular este número já está na linha que abre o resumo */}
        <Metric
          icon={Clock}
          tone="bg-info-muted text-info"
          aside={unpaid.length > 0 && `${unpaid.length} fatura${unpaid.length !== 1 ? "s" : ""}`}
          className="hidden sm:flex"
        >
          <p className="text-[11px] text-fg-secondary">Total em aberto</p>
          <p className="text-lg font-bold text-info">{formatCurrency(totalOpen)}</p>
          <p className="text-[11px] text-fg-secondary">
            {cardsCount > 0 ? `em ${cardsCount} ${cardsCount === 1 ? "cartão" : "cartões"}` : "Nenhuma fatura em aberto"}
          </p>
        </Metric>

        <Metric
          icon={AlertCircle}
          tone={isLate ? "bg-negative-muted text-negative" : isUrgent ? "bg-warning-muted text-warning" : "bg-raised text-fg-secondary"}
          aside={nextDue?.creditCardName}
          className="col-span-2 sm:col-span-1"
        >
          <p className="text-[11px] text-fg-secondary">Próximo vencimento</p>
          <p className={cn("text-base font-bold sm:text-lg", isLate ? "text-negative" : isUrgent ? "text-warning" : "text-fg")}>
            {nextDue ? formatCurrency(invoiceOutstanding(nextDue)) : "—"}
          </p>
          <p className="text-[11px] text-fg-secondary">
            {nextDue ? `${dueLabel(nextDue.dueDate)} · ${formatDate(nextDue.dueDate)}` : "Nenhuma fatura pendente"}
          </p>
        </Metric>

        <Metric icon={Calendar} tone="bg-brand-muted text-brand-soft" aside={formatMonthYear(selectedYm)}>
          <p className="text-[11px] text-fg-secondary">Faturado no mês</p>
          <p className="text-base font-bold text-fg sm:text-lg">
            {monthInvoices.length > 0 ? formatCurrency(billed) : "—"}
          </p>
          {monthInvoices.length > 0 && (
            <>
              <div className="h-1 overflow-hidden rounded-full bg-line">
                <div className={cn("h-1 rounded-full transition-all", allPaid ? "bg-positive" : "bg-brand")} style={{ width: `${pct}%` }} />
              </div>
              <p className="text-[11px] text-fg-secondary">
                {allPaid ? "Tudo quitado" : `falta ${formatCurrency(Math.max(0, roundMoney(billed - settled)))}`}
              </p>
            </>
          )}
        </Metric>

        <Metric icon={DollarSign} tone="bg-brand-muted text-brand-soft" aside={formatMonthYear(selectedYm)}>
          <div>
            <p className="text-[11px] text-fg-secondary">A receber</p>
            <p className="text-sm font-bold text-warning">{monthSummary ? formatCurrency(monthSummary.receivable) : "—"}</p>
          </div>
          <div className="border-t border-line pt-1.5">
            <p className="text-[11px] text-fg-secondary">Total pessoal</p>
            <p className="text-sm font-bold text-fg">{monthSummary ? formatCurrency(monthSummary.personal) : "—"}</p>
          </div>
        </Metric>
      </div>
    </section>
  );
}

interface DueAlertProps {
  invoices: InvoiceWithCard[];
  /** Fatura já aberta na página: não precisa de atalho para ela mesma. */
  currentInvoiceId?: string;
  onOpen: (invoice: InvoiceWithCard) => void;
}

/** Atalho para a fatura atrasada (ou prestes a vencer) mais urgente. */
export function InvoiceDueAlert({ invoices, currentInvoiceId, onOpen }: DueAlertProps) {
  const urgent = unpaidByDueDate(invoices).filter(
    (inv) => inv.id !== currentInvoiceId && daysUntil(inv.dueDate) <= URGENT_DAYS
  );
  const first = urgent[0];
  if (!first) return null;
  const isLate = daysUntil(first.dueDate) <= 0;

  return (
    <button
      type="button"
      onClick={() => onOpen(first)}
      className={cn(
        "flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left",
        isLate ? "border-negative/40 bg-negative-muted" : "border-warning/40 bg-warning-muted"
      )}
    >
      <AlertCircle size={18} className={cn("shrink-0", isLate ? "text-negative" : "text-warning")} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-fg">{first.creditCardName}</span>
        <span className="block text-xs text-fg-secondary">
          {dueLabel(first.dueDate)}
          {urgent.length > 1 && ` · mais ${urgent.length - 1} para pagar`}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className={cn("block text-sm font-bold", isLate ? "text-negative" : "text-warning")}>
          {formatCurrency(invoiceOutstanding(first))}
        </span>
        <span className="block text-xs font-medium text-fg-secondary">Ver fatura</span>
      </span>
    </button>
  );
}
