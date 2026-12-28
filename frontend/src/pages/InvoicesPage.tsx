import { useQuery } from "@apollo/client";
import { forwardRef, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CreditCard as CardIcon, DollarSign, Receipt } from "lucide-react";

import { InvoiceDueAlert, InvoicesSummary } from "@/components/invoices/InvoicesSummary";
import { InvoiceTransactions } from "@/components/invoices/InvoiceTransactions";
import { PayInvoiceModal } from "@/components/PayInvoiceModal";
import { InvoiceTimeline } from "@/components/charts/InvoiceTimeline";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { InvoiceStatusBadge } from "@/components/ui/InvoiceStatusBadge";
import {
  CREDIT_CARDS_QUERY,
  ALL_INVOICES_QUERY,
  INVOICES_QUERY,
} from "@/graphql/queries/creditCards";
import { INVOICE_TRANSACTIONS_QUERY, INVOICE_MONTH_SUMMARY_QUERY } from "@/graphql/queries/transactions";
import { ACCOUNTS_QUERY } from "@/graphql/queries/accounts";
import {
  cn,
  CREDIT_CARD_BRAND_LABELS,
  daysUntil,
  dueLabel,
  formatCurrency,
  formatDate,
  formatMonthYear,
  invoiceOutstanding,
  invoiceSettled,
  todayISO,
} from "@/lib/utils";
import { useCenteredItem } from "@/lib/useCenteredItem";
import type { Account, CreditCard, Invoice, InvoiceWithCard, Transaction } from "@/types";

export function InvoicesPage() {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  /** Mês (YYYY-MM) escolhido pela pessoa; null = o da fatura vigente do cartão. */
  const [chosenYm, setChosenYm] = useState<string | null>(null);
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);

  const { data: cardsData, loading: cardsLoading, error: cardsError, refetch: refetchCards } =
    useQuery<{ creditCards: CreditCard[] }>(CREDIT_CARDS_QUERY);
  // cache-and-network: uma compra no crédito lançada em outra tela (modal
  // rápido) precisa refletir aqui sem exigir F5.
  const { data: allInvData } = useQuery<{ allInvoices: InvoiceWithCard[] }>(ALL_INVOICES_QUERY, {
    fetchPolicy: "cache-and-network",
  });
  const { data: accountsData } = useQuery<{ accounts: Account[] }>(ACCOUNTS_QUERY);

  const cards = cardsData?.creditCards ?? [];
  const allInvoices = allInvData?.allInvoices ?? [];
  const accounts = accountsData?.accounts ?? [];

  const selectedCard = cards.find((c) => c.id === selectedCardId) ?? cards[0] ?? null;
  const { scrollerRef, itemRef } = useCenteredItem<HTMLButtonElement>(selectedCard?.id ?? "");
  const selectedYm = chosenYm ?? (selectedCard?.currentInvoice?.referenceMonth ?? todayISO()).slice(0, 7);

  const { data: cardInvData, loading: cardInvLoading } = useQuery<{ invoices: Invoice[] }>(INVOICES_QUERY, {
    variables: { creditCardId: selectedCard?.id },
    skip: !selectedCard,
  });
  const cardInvoices = useMemo(
    () => [...(cardInvData?.invoices ?? [])].sort((a, b) => a.referenceMonth.localeCompare(b.referenceMonth)),
    [cardInvData]
  );
  const invoiceMonths = useMemo(
    () => cardInvoices.map((inv) => ({ ym: inv.referenceMonth.slice(0, 7), status: inv.status, totalAmount: inv.totalAmount })),
    [cardInvoices]
  );
  const selectedInvoice = cardInvoices.find((inv) => inv.referenceMonth.startsWith(selectedYm)) ?? null;

  const [year, month] = selectedYm.split("-").map(Number);
  const { data: monthSummaryData, previousData: monthSummaryPrev } = useQuery<{
    invoiceMonthSummary: { total: number; receivable: number; personal: number };
  }>(INVOICE_MONTH_SUMMARY_QUERY, {
    variables: { year, month },
    skip: !selectedCard,
    fetchPolicy: "cache-and-network",
  });
  const monthSummary = (monthSummaryData ?? monthSummaryPrev)?.invoiceMonthSummary ?? null;

  const { data: txData, loading: txLoading, error: txError, refetch: refetchTx } = useQuery<{
    invoiceTransactions: Transaction[];
  }>(INVOICE_TRANSACTIONS_QUERY, {
    variables: { invoiceId: selectedInvoice?.id },
    skip: !selectedInvoice,
  });

  function openInvoice(cardId: string, ym: string | null) {
    setSelectedCardId(cardId);
    setChosenYm(ym);
  }

  function openPay(invoice: Invoice) {
    // Fixa o mês: ao quitar, a fatura vigente muda e a tela pularia para outra.
    setChosenYm(selectedYm);
    setPayingInvoice(invoice);
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      {/* No celular o título já está na barra do topo */}
      <div className="hidden md:block">
        <h1 className="text-2xl font-bold tracking-tight text-fg">Faturas</h1>
        <p className="mt-1 text-sm text-fg-secondary">Acompanhe as faturas dos seus cartões</p>
      </div>

      {cards.length === 0 ? (
        cardsLoading ? (
          <div className="space-y-4" aria-hidden="true">
            <div className="h-12 animate-pulse rounded-xl bg-card" />
            <div className="h-20 animate-pulse rounded-xl bg-card" />
            <div className="h-52 animate-pulse rounded-xl bg-card" />
          </div>
        ) : (
          <Card className="flex flex-col items-center gap-3 py-12 text-center">
            <CardIcon size={36} className="text-fg-muted" />
            {cardsError ? (
              <>
                <p role="alert" className="text-sm text-fg-secondary">Não foi possível carregar seus cartões.</p>
                <Button variant="secondary" onClick={() => refetchCards()}>Tentar de novo</Button>
              </>
            ) : (
              <>
                <p className="text-sm text-fg-secondary">Nenhum cartão cadastrado.</p>
                <Link
                  to="/credit-cards"
                  className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-fg hover:bg-brand-hover"
                >
                  Cadastrar cartão
                </Link>
              </>
            )}
          </Card>
        )
      ) : (
        <>
          <InvoicesSummary invoices={allInvoices} selectedYm={selectedYm} monthSummary={monthSummary} />

          <InvoiceDueAlert
            invoices={allInvoices}
            currentInvoiceId={selectedInvoice?.id}
            onOpen={(inv) => openInvoice(inv.creditCardId, inv.referenceMonth.slice(0, 7))}
          />

          {/* A margem negativa deixa a faixa rolar até a borda da tela no celular */}
          <div
            ref={scrollerRef}
            role="group"
            aria-label="Cartões"
            className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-1 sm:gap-3 sm:px-1"
          >
            {cards.map((card) => (
              <CardOption
                key={card.id}
                ref={card.id === selectedCard?.id ? itemRef : undefined}
                card={card}
                active={card.id === selectedCard?.id}
                invoice={
                  allInvoices.find((i) => i.creditCardId === card.id && i.referenceMonth.startsWith(selectedYm)) ?? null
                }
                onSelect={() => openInvoice(card.id, null)}
              />
            ))}
          </div>

          {invoiceMonths.length > 0 && (
            <InvoiceTimeline months={invoiceMonths} selectedYm={selectedYm} onSelect={setChosenYm} />
          )}

          {cardInvLoading && !cardInvData ? (
            <div className="h-52 animate-pulse rounded-xl bg-card" aria-hidden="true" />
          ) : selectedInvoice ? (
            <InvoiceDetails invoice={selectedInvoice} onPay={() => openPay(selectedInvoice)} />
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line py-10">
              <Receipt size={28} className="text-fg-muted" />
              <p className="text-sm text-fg-muted">Sem fatura em {formatMonthYear(selectedYm)}.</p>
            </div>
          )}

          {selectedCard && <CardLimit card={selectedCard} />}

          {selectedInvoice && (
            <InvoiceTransactions
              key={selectedInvoice.id}
              transactions={txData?.invoiceTransactions ?? []}
              loading={txLoading}
              failed={!!txError}
              onRetry={() => refetchTx()}
            />
          )}
        </>
      )}

      <PayInvoiceModal
        invoice={payingInvoice}
        accounts={accounts}
        defaultAccountId={selectedCard?.accountId}
        onClose={() => setPayingInvoice(null)}
      />
    </div>
  );
}

function limitUsage(card: CreditCard) {
  const used = card.totalLimit - card.availableLimit;
  const pct = card.totalLimit > 0 ? Math.min(100, Math.max(0, (used / card.totalLimit) * 100)) : 0;
  return { used, pct, color: pct > 90 ? "bg-negative" : pct > 70 ? "bg-warning" : "bg-brand" };
}

interface CardOptionProps {
  card: CreditCard;
  /** Fatura do cartão no mês exibido, quando existe. */
  invoice: Invoice | null;
  active: boolean;
  onSelect: () => void;
}

const CardOption = forwardRef<HTMLButtonElement, CardOptionProps>(({ card, invoice, active, onSelect }, ref) => {
  const inv = invoice ?? card.currentInvoice ?? null;
  const usage = limitUsage(card);

  return (
    <button
      ref={ref}
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "flex w-56 shrink-0 flex-col gap-2 rounded-xl border p-3 text-left transition-colors sm:gap-3 sm:p-4",
        active ? "border-brand-soft/50 bg-brand-muted" : "border-line bg-card hover:border-brand-soft/20"
      )}
    >
      <span className="flex w-full items-center gap-2">
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", active ? "bg-brand" : "bg-canvas")}>
          <CardIcon size={14} className={active ? "text-brand-fg" : "text-fg-muted"} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-sm font-semibold", active ? "text-fg" : "text-fg-secondary")}>{card.name}</span>
          <span className="block text-[11px] text-fg-secondary">
            {CREDIT_CARD_BRAND_LABELS[card.brand] ?? card.brand}
          </span>
        </span>
      </span>

      {inv ? (
        <span className="flex w-full items-end justify-between gap-2">
          <span className="min-w-0">
            <span className="block text-[11px] text-fg-secondary">{formatMonthYear(inv.referenceMonth)}</span>
            <span className="block text-lg font-bold text-fg sm:text-xl">{formatCurrency(inv.totalAmount)}</span>
            {inv.status !== "paid" && invoiceSettled(inv) > 0 && (
              <span className="block text-[11px] text-warning">falta {formatCurrency(invoiceOutstanding(inv))}</span>
            )}
          </span>
          <InvoiceStatusBadge status={inv.status} />
        </span>
      ) : (
        <span className="text-xs text-fg-secondary">Sem fatura</span>
      )}

      <span className="mt-auto block w-full">
        <span className="block h-1.5 overflow-hidden rounded-full bg-line">
          <span className={cn("block h-1.5 rounded-full", usage.color)} style={{ width: `${usage.pct}%` }} />
        </span>
        <span className="mt-1 flex justify-between text-[11px] text-fg-secondary">
          <span><span className="text-positive">{formatCurrency(card.availableLimit)}</span> disponível</span>
          <span>{usage.pct.toFixed(0)}%</span>
        </span>
      </span>
    </button>
  );
});
CardOption.displayName = "CardOption";

function InvoiceDetails({ invoice, onPay }: { invoice: Invoice; onPay: () => void }) {
  const isPaid = invoice.status === "paid";
  const outstanding = invoiceOutstanding(invoice);
  const settled = invoiceSettled(invoice);
  const canPay = !isPaid && outstanding > 0;
  const days = daysUntil(invoice.dueDate);
  const dueColor = !canPay ? "text-fg-secondary" : days <= 0 ? "text-negative" : days <= 3 ? "text-warning" : "text-fg-secondary";

  return (
    <section aria-label={`Fatura de ${formatMonthYear(invoice.referenceMonth)}`} className="space-y-4 rounded-xl border border-line bg-card p-4 sm:p-5">
      <div>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-fg-secondary">Fatura de {formatMonthYear(invoice.referenceMonth)}</h2>
          <InvoiceStatusBadge status={invoice.status} />
        </div>
        <p className="mt-1 text-3xl font-bold tracking-tight text-fg">{formatCurrency(invoice.totalAmount)}</p>
        <p className={cn("mt-1 text-sm font-medium", dueColor)}>
          {canPay ? `${dueLabel(invoice.dueDate)} · ${formatDate(invoice.dueDate)}` : `Vencimento em ${formatDate(invoice.dueDate)}`}
        </p>
        <p className="mt-0.5 text-xs text-fg-muted">Fechamento em {formatDate(invoice.closingDate)}</p>
      </div>

      {settled > 0 && !isPaid && invoice.totalAmount > 0 && (
        <div>
          <div className="h-2 overflow-hidden rounded-full bg-line">
            <div className="h-2 rounded-full bg-brand" style={{ width: `${Math.min(100, (settled / invoice.totalAmount) * 100)}%` }} />
          </div>
          <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs">
            <span className="text-fg-secondary">{formatCurrency(invoice.paidAmount)} pago</span>
            {outstanding > 0 && <span className="font-semibold text-warning">falta {formatCurrency(outstanding)}</span>}
          </div>
        </div>
      )}
      {invoice.financedAmount > 0 && (
        <p className="text-xs text-brand-soft">{formatCurrency(invoice.financedAmount)} parcelado nas próximas faturas</p>
      )}

      {canPay && (
        <Button onClick={onPay} className="min-h-12 w-full sm:min-h-10">
          <DollarSign size={15} /> Pagar fatura
        </Button>
      )}
    </section>
  );
}

function CardLimit({ card }: { card: CreditCard }) {
  const { used, pct, color } = limitUsage(card);
  return (
    <section aria-label="Limite do cartão" className="rounded-xl border border-line bg-card px-4 py-3">
      <div className="flex items-baseline justify-between gap-3 text-xs text-fg-secondary">
        <span><span className="text-sm font-bold text-positive">{formatCurrency(card.availableLimit)}</span> disponível</span>
        <span className="text-right">de {formatCurrency(card.totalLimit)}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
        <div className={cn("h-1.5 rounded-full", color)} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-[11px] text-fg-muted">
        {formatCurrency(used)} usado ({pct.toFixed(0)}%) · fecha dia {card.closingDay} · vence dia {card.dueDay}
      </p>
    </section>
  );
}
