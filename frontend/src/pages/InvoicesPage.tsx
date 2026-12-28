import { useQuery } from "@apollo/client";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CreditCard as CardIcon } from "lucide-react";

import { AllCardsSummary } from "@/components/invoices/AllCardsSummary";
import { InvoiceDueAlert } from "@/components/invoices/InvoiceDueAlert";
import { InvoiceHero } from "@/components/invoices/InvoiceHero";
import { InvoiceTransactions } from "@/components/invoices/InvoiceTransactions";
import { PayInvoiceModal } from "@/components/PayInvoiceModal";
import { InvoiceMonthBars } from "@/components/charts/InvoiceMonthBars";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  CREDIT_CARDS_QUERY,
  ALL_INVOICES_QUERY,
  INVOICES_QUERY,
} from "@/graphql/queries/creditCards";
import { INVOICE_TRANSACTIONS_QUERY, INVOICE_MONTH_SUMMARY_QUERY } from "@/graphql/queries/transactions";
import { ACCOUNTS_QUERY } from "@/graphql/queries/accounts";
import { cn, todayISO } from "@/lib/utils";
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
          <InvoiceDueAlert
            invoices={allInvoices}
            currentInvoiceId={selectedInvoice?.id}
            onOpen={(inv) => openInvoice(inv.creditCardId, inv.referenceMonth.slice(0, 7))}
          />

          {/* A margem negativa deixa a faixa rolar até a borda da tela no celular */}
          {cards.length > 1 && (
            <div
              ref={scrollerRef}
              role="group"
              aria-label="Cartões"
              className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
            >
              {cards.map((card) => {
                const active = card.id === selectedCard?.id;
                return (
                  <button
                    key={card.id}
                    ref={active ? itemRef : undefined}
                    type="button"
                    onClick={() => openInvoice(card.id, null)}
                    aria-pressed={active}
                    className={cn(
                      "min-h-11 max-w-48 shrink-0 truncate rounded-full border px-4 text-sm font-semibold transition-colors",
                      active ? "border-brand bg-brand text-brand-fg" : "border-line bg-card text-fg-secondary hover:text-fg"
                    )}
                  >
                    {card.name}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-6">
            <div className="flex min-w-0 flex-col gap-4">
              {cardInvLoading && !cardInvData ? (
                <div className="h-72 animate-pulse rounded-2xl bg-card" aria-hidden="true" />
              ) : (
                selectedCard && <InvoiceHero card={selectedCard} invoice={selectedInvoice} ym={selectedYm} onPay={openPay} />
              )}

              {invoiceMonths.length > 0 && (
                <section aria-label="Faturas por mês" className="rounded-2xl border border-line bg-card pb-1 pt-3">
                  <h2 className="px-4 text-sm font-semibold text-fg">Faturas por mês</h2>
                  <InvoiceMonthBars months={invoiceMonths} selectedYm={selectedYm} onSelect={setChosenYm} />
                </section>
              )}

              <AllCardsSummary
                cards={cards}
                invoices={allInvoices}
                ym={selectedYm}
                selectedCardId={selectedCard?.id}
                monthSummary={monthSummary}
                onSelect={(id) => openInvoice(id, selectedYm)}
              />
            </div>

            {selectedInvoice && (
              <InvoiceTransactions
                key={selectedInvoice.id}
                transactions={txData?.invoiceTransactions ?? []}
                loading={txLoading}
                failed={!!txError}
                onRetry={() => refetchTx()}
              />
            )}
          </div>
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
