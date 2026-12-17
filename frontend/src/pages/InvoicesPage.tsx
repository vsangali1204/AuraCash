import { useQuery } from "@apollo/client";
import { useState, useMemo, useEffect } from "react";
import {
  CreditCard as CardIcon,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  Clock,
  Tag,
  Receipt,
  Calendar,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PayInvoiceModal } from "@/components/PayInvoiceModal";
import { InvoiceTimeline } from "@/components/charts/InvoiceTimeline";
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
  formatCurrency,
  formatDate,
  formatMonthYear,
  CREDIT_CARD_BRAND_LABELS,
  invoiceOutstanding,
  invoiceSettled,
} from "@/lib/utils";
import type { Account, CreditCard, Invoice, InvoiceWithCard, Transaction } from "@/types";
import { tokenRgb } from "@/lib/theme";

function getMonthYM(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function parseMonthYM(ym: string): { year: number; month: number } {
  const parts = ym.split("-");
  return { year: Number(parts[0]), month: Number(parts[1]) };
}

const StatusBadge = InvoiceStatusBadge;

export function InvoicesPage() {
  const now = new Date();
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [navMonth, setNavMonth] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 });
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);

  const { data: cardsData, loading: cardsLoading } = useQuery<{ creditCards: CreditCard[] }>(CREDIT_CARDS_QUERY);
  // cache-and-network: uma compra no crédito lançada em outra tela (modal
  // rápido) precisa refletir aqui sem exigir F5.
  const { data: allInvData } = useQuery<{ allInvoices: InvoiceWithCard[] }>(ALL_INVOICES_QUERY, {
    fetchPolicy: "cache-and-network",
  });
  const { data: accountsData } = useQuery<{ accounts: Account[] }>(ACCOUNTS_QUERY);

  const cards = cardsData?.creditCards ?? [];
  const allInvoices = allInvData?.allInvoices ?? [];
  const accounts = accountsData?.accounts ?? [];

  const effectiveCardId = selectedCardId ?? cards[0]?.id ?? null;
  const selectedCard = cards.find((c) => c.id === effectiveCardId) ?? null;

  // Auto-seleciona o mês da fatura vigente ao trocar de cartão
  useEffect(() => {
    if (!effectiveCardId || !cards.length) return;
    const card = cards.find((c) => c.id === effectiveCardId);
    if (card?.currentInvoice?.referenceMonth) {
      setNavMonth(parseMonthYM(card.currentInvoice.referenceMonth));
    }
  }, [effectiveCardId]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: cardInvData, loading: cardInvLoading } = useQuery<{ invoices: Invoice[] }>(INVOICES_QUERY, {
    variables: { creditCardId: effectiveCardId },
    skip: !effectiveCardId,
  });
  const cardInvoices = cardInvData?.invoices ?? [];

  // Meses disponíveis (chips de histórico), ordem crescente (mais antigo → mais recente)
  const invoiceMonths = useMemo(() =>
    [...cardInvoices]
      .sort((a, b) => a.referenceMonth.localeCompare(b.referenceMonth))
      .map((inv) => ({ ym: inv.referenceMonth.slice(0, 7), status: inv.status, totalAmount: inv.totalAmount })),
    [cardInvoices]
  );

  const selectedMonthYM = getMonthYM(navMonth.year, navMonth.month);
  const selectedInvoice = cardInvoices.find((inv) => inv.referenceMonth.startsWith(selectedMonthYM)) ?? null;

  const { data: monthSummaryData, loading: monthSummaryLoading, previousData: monthSummaryPrev } = useQuery<{
    invoiceMonthSummary: { total: number; receivable: number; personal: number };
  }>(INVOICE_MONTH_SUMMARY_QUERY, {
    variables: { year: navMonth.year, month: navMonth.month },
    fetchPolicy: "cache-and-network",
  });
  const monthSummary = monthSummaryData?.invoiceMonthSummary ?? monthSummaryPrev?.invoiceMonthSummary ?? null;

  const { data: txData, loading: txLoading, previousData: txPrevData } = useQuery<{ invoiceTransactions: Transaction[] }>(
    INVOICE_TRANSACTIONS_QUERY,
    { variables: { invoiceId: selectedInvoice?.id }, skip: !selectedInvoice }
  );
  const transactions = txData?.invoiceTransactions ?? txPrevData?.invoiceTransactions ?? [];

  const metrics = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);

    // Total em aberto (todas as faturas não pagas, todos os cartões)
    const openInvoices = allInvoices.filter((inv) => ["open", "partial", "closed"].includes(inv.status));
    const totalOpen = openInvoices.reduce((sum, inv) => sum + invoiceOutstanding(inv), 0);
    const openCount = openInvoices.length;
    const openCardsCount = new Set(openInvoices.map((i) => i.creditCardId)).size;

    // Próximo vencimento — fatura não paga com due date mais próxima
    const unpaidSorted = allInvoices
      .filter((inv) => inv.status !== "paid" && inv.totalAmount > 0)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const nextDueInvoice = unpaidSorted[0] ?? null;
    const nextDueDiffDays = nextDueInvoice
      ? Math.round((new Date(nextDueInvoice.dueDate).getTime() - new Date(todayStr).getTime()) / 86400000)
      : null;

    return { totalOpen, openCount, openCardsCount, nextDueInvoice, nextDueDiffDays };
  }, [allInvoices]);

  const groupedTxs = useMemo(() => {
    const groups = new Map<string, Transaction[]>();
    [...transactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .forEach((tx) => {
        const list = groups.get(tx.date) ?? [];
        list.push(tx);
        groups.set(tx.date, list);
      });
    return Array.from(groups.entries());
  }, [transactions]);

  function openPay(inv: Invoice) {
    setPayingInvoice(inv);
  }

  const usedAmount = selectedCard ? selectedCard.totalLimit - selectedCard.availableLimit : 0;
  const usedPct = selectedCard && selectedCard.totalLimit > 0
    ? Math.min(100, (usedAmount / selectedCard.totalLimit) * 100)
    : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold tracking-tight text-fg sm:text-2xl">Faturas</h1>
        <p className="mt-1 text-sm text-fg-secondary">Acompanhe as faturas dos seus cartões</p>
      </div>

      {/* Métricas — 4 cards distintos e não redundantes */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {/* Card 1 — Total em aberto (global, todos os cartões/meses) */}
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3 sm:p-4">
          <div className="flex items-center justify-between">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-info-muted">
              <Clock size={14} className="text-info" />
            </div>
            {metrics.openCount > 0 && (
              <span className="text-[11px] text-fg-muted">
                {metrics.openCount} fatura{metrics.openCount !== 1 ? "s" : ""}
              </span>
            )}
          </div>
          <p className="text-[11px] text-fg-muted">Total em aberto</p>
          <p className="text-base font-bold tabular-nums text-info sm:text-lg">
            {formatCurrency(metrics.totalOpen)}
          </p>
          <p className="text-[11px] text-fg-muted">
            {metrics.openCardsCount > 0
              ? `em ${metrics.openCardsCount} cartão${metrics.openCardsCount !== 1 ? "ões" : ""}`
              : "Nenhuma fatura em aberto"}
          </p>
        </div>

        {/* Card 2 — Próximo vencimento (fatura mais urgente) */}
        {(() => {
          const inv = metrics.nextDueInvoice;
          const diff = metrics.nextDueDiffDays;
          const isOverdue = diff !== null && diff < 0;
          const isToday = diff === 0;
          const isUrgent = diff !== null && diff <= 3 && diff >= 0;
          const color = isOverdue || isToday ? "text-negative" : isUrgent ? "text-warning" : "text-fg";
          const iconColor = isOverdue || isToday ? "text-negative" : isUrgent ? "text-warning" : "text-fg-secondary";
          const iconBg = isOverdue || isToday ? "bg-negative-muted" : isUrgent ? "bg-warning-muted" : "bg-raised";
          const subText = !inv
            ? "Nenhuma fatura pendente"
            : isOverdue
              ? `${Math.abs(diff!)} dia${Math.abs(diff!) !== 1 ? "s" : ""} em atraso`
              : isToday
                ? "Vence hoje"
                : `vence em ${diff} dia${diff !== 1 ? "s" : ""}`;
          return (
            <div className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3 sm:p-4">
              <div className="flex items-center justify-between">
                <div className={cn("flex h-7 w-7 items-center justify-center rounded-lg", iconBg)}>
                  <AlertCircle size={14} className={iconColor} />
                </div>
                {inv && (
                  <span className="max-w-[120px] truncate text-[11px] text-fg-muted">{inv.creditCardName}</span>
                )}
              </div>
              <p className="text-[11px] text-fg-muted">Próximo vencimento</p>
              <p className={cn("text-base font-bold tabular-nums sm:text-lg", color)}>
                {inv ? formatCurrency(invoiceOutstanding(inv)) : "—"}
              </p>
              <p className="text-[11px] text-fg-muted">
                {inv ? `${subText} · ${formatDate(inv.dueDate)}` : subText}
              </p>
            </div>
          );
        })()}

        {/* Card 3 — Mês selecionado (dinâmico, muda com o chip) */}
        {(() => {
          const monthInvoices = allInvoices.filter((inv) => inv.referenceMonth.startsWith(selectedMonthYM));
          const totalFaturado = monthInvoices.reduce((s, inv) => s + inv.totalAmount, 0);
          const totalPago = monthInvoices.reduce((s, inv) => s + inv.paidAmount, 0);
          const pct = totalFaturado > 0 ? (totalPago / totalFaturado) * 100 : 0;
          const allPaid = monthInvoices.length > 0 && monthInvoices.every((inv) => inv.status === "paid");
          return (
            <div className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3 sm:p-4">
              <div className="flex items-center justify-between">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-muted">
                  <Calendar size={14} className="text-brand-soft" />
                </div>
                {monthInvoices.length > 0 && (
                  <span className="text-[11px] text-fg-muted capitalize">{formatMonthYear(selectedMonthYM)}</span>
                )}
              </div>
              <p className="text-[11px] text-fg-muted">Faturado no mês</p>
              <p className="text-base font-bold tabular-nums text-fg sm:text-lg">
                {monthInvoices.length > 0 ? formatCurrency(totalFaturado) : "—"}
              </p>
              {monthInvoices.length > 0 && (
                <>
                  <div className="h-1 rounded-full bg-line overflow-hidden">
                    <div
                      className={cn("h-1 rounded-full transition-all", allPaid ? "bg-positive" : "bg-brand")}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-fg-muted">
                    {allPaid
                      ? "Tudo quitado"
                      : `${formatCurrency(totalPago)} pago · ${formatCurrency(totalFaturado - totalPago)} restante`}
                  </p>
                </>
              )}
            </div>
          );
        })()}

        {/* Card 4 — A receber e Total pessoal do mês (dados reais de lançamentos) */}
        <div className={cn(
          "flex flex-col gap-2 rounded-xl border border-line bg-card p-3 sm:p-4",
          "transition-opacity duration-200",
          monthSummaryLoading && !monthSummary && "opacity-60"
        )}>
          <div className="flex items-center justify-between">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-muted">
              <DollarSign size={14} className="text-brand-soft" />
            </div>
            <span className="text-[11px] text-fg-muted capitalize">{formatMonthYear(selectedMonthYM)}</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <div>
              <p className="text-[11px] text-fg-muted">A receber</p>
              <p className={cn("text-sm font-bold tabular-nums text-warning", monthSummaryLoading && !monthSummary && "animate-pulse")}>
                {monthSummary ? formatCurrency(monthSummary.receivable) : "—"}
              </p>
            </div>
            <div className="h-px bg-line" />
            <div>
              <p className="text-[11px] text-fg-muted">Total pessoal</p>
              <p className={cn("text-sm font-bold tabular-nums text-fg", monthSummaryLoading && !monthSummary && "animate-pulse")}>
                {monthSummary ? formatCurrency(monthSummary.personal) : "—"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Seletor de cartões — cards maiores */}
      {cardsLoading ? (
        <div className="flex gap-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-32 w-52 shrink-0 animate-pulse rounded-xl bg-card" />
          ))}
        </div>
      ) : cards.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-12">
          <CardIcon size={36} className="text-fg-muted" />
          <p className="text-sm text-fg-muted">Nenhum cartão cadastrado.</p>
        </Card>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory scroll-px-4">
          {cards.map((card) => {
            const isActive = card.id === effectiveCardId;
            // Mostra a fatura do mês selecionado, não necessariamente a vigente
            const inv = allInvoices.find(
              (i) => i.creditCardId === card.id && i.referenceMonth.startsWith(selectedMonthYM)
            ) ?? card.currentInvoice;
            const cardUsed = card.totalLimit - card.availableLimit;
            const cardUsedPct = card.totalLimit > 0 ? Math.min(100, (cardUsed / card.totalLimit) * 100) : 0;

            return (
              <button
                key={card.id}
                onClick={() => setSelectedCardId(card.id)}
                className={cn(
                  "flex w-56 shrink-0 snap-start flex-col gap-3 rounded-xl border p-4 text-left transition-all",
                  isActive
                    ? "border-brand-soft/40 bg-brand-muted"
                    : "border-line bg-card hover:border-brand-soft/20"
                )}
              >
                {/* Ícone + nome (linha própria para não cortar) */}
                <div className="flex items-start gap-2">
                  <div className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg mt-0.5",
                    isActive ? "bg-brand-muted" : "bg-canvas"
                  )}>
                    <CardIcon size={13} className={isActive ? "text-brand-soft" : "text-fg-muted"} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm font-semibold leading-tight break-words", isActive ? "text-fg" : "text-fg-secondary")}>
                      {card.name}
                    </p>
                    <p className="text-[11px] text-fg-secondary mt-0.5">
                      {CREDIT_CARD_BRAND_LABELS[card.brand] ?? card.brand}
                    </p>
                  </div>
                </div>

                {/* Fatura do mês selecionado */}
                {inv ? (
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-fg-secondary mb-0.5">
                        {formatMonthYear(inv.referenceMonth)}
                      </p>
                      <p className={cn("text-xl font-bold tabular-nums", isActive ? "text-fg" : "text-fg")}>
                        {formatCurrency(inv.totalAmount)}
                      </p>
                      {inv.status !== "paid" && invoiceSettled(inv) > 0 && (
                        <p className="text-[11px] text-warning mt-0.5">
                          falta {formatCurrency(invoiceOutstanding(inv))}
                        </p>
                      )}
                      {inv.financedAmount > 0 && (
                        <p className="text-[11px] text-brand-soft mt-0.5">
                          {formatCurrency(inv.financedAmount)} parcelado
                        </p>
                      )}
                    </div>
                    <StatusBadge status={inv.status} />
                  </div>
                ) : (
                  <p className="text-xs text-fg-secondary italic">Sem fatura neste mês</p>
                )}

                {/* Barra de limite */}
                <div>
                  <div className="h-1.5 rounded-full bg-line overflow-hidden">
                    <div
                      className={cn(
                        "h-1.5 rounded-full transition-all",
                        cardUsedPct > 90 ? "bg-negative" : cardUsedPct > 70 ? "bg-warning" : "bg-brand"
                      )}
                      style={{ width: `${cardUsedPct}%` }}
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <p className="text-[11px] text-fg-secondary">
                      <span className="text-positive">{formatCurrency(card.availableLimit)}</span> disponível
                    </p>
                    <p className="text-[11px] text-fg-secondary">{cardUsedPct.toFixed(0)}%</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Conteúdo do cartão selecionado */}
      {selectedCard && (
        <div className="space-y-4">
          {/* Info do cartão selecionado */}
          <div className="rounded-xl border border-line bg-card p-3 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-muted">
                  <CardIcon size={15} className="text-brand-soft" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-fg truncate">{selectedCard.name}</p>
                  <p className="text-[11px] text-fg-muted">
                    {CREDIT_CARD_BRAND_LABELS[selectedCard.brand] ?? selectedCard.brand}
                    {" · "}fecha dia {selectedCard.closingDay} · vence dia {selectedCard.dueDay}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-right shrink-0">
                <div>
                  <p className="text-[11px] text-fg-muted">Disponível</p>
                  <p className="text-sm font-bold text-positive tabular-nums">{formatCurrency(selectedCard.availableLimit)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-fg-muted">Limite total</p>
                  <p className="text-sm font-bold text-fg tabular-nums">{formatCurrency(selectedCard.totalLimit)}</p>
                </div>
              </div>
            </div>
            <div className="mt-3 h-1.5 rounded-full bg-line overflow-hidden">
              <div
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  usedPct > 90 ? "bg-negative" : usedPct > 70 ? "bg-warning" : "bg-brand"
                )}
                style={{ width: `${usedPct}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] text-fg-muted">
              {formatCurrency(usedAmount)} usado · {usedPct.toFixed(0)}% do limite
            </p>
          </div>

          {/* Timeline de faturas — histórico com linha e valores */}
          {invoiceMonths.length > 0 && (
            <InvoiceTimeline
              months={invoiceMonths}
              selectedYm={selectedMonthYM}
              onSelect={(ym) => setNavMonth(parseMonthYM(ym))}
            />
          )}

          {/* Resumo da fatura */}
          {cardInvLoading ? (
            <div className="h-36 animate-pulse rounded-xl bg-card" />
          ) : selectedInvoice ? (
            <div className="rounded-xl border border-line bg-card overflow-hidden">
              <div className="p-4 sm:p-5 space-y-4">
                {/* Valor + status + datas */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-3xl font-bold text-fg tabular-nums">
                      {formatCurrency(selectedInvoice.totalAmount)}
                    </p>
                    <div className="mt-2">
                      <StatusBadge status={selectedInvoice.status} />
                    </div>
                  </div>
                  <div className="text-right text-xs text-fg-muted shrink-0 space-y-1">
                    <div className="flex items-center justify-end gap-1">
                      <Calendar size={11} />
                      <span>Fecha {formatDate(selectedInvoice.closingDate)}</span>
                    </div>
                    <div className="flex items-center justify-end gap-1">
                      <AlertCircle size={11} className="text-warning" />
                      <span className="text-warning">Vence {formatDate(selectedInvoice.dueDate)}</span>
                    </div>
                  </div>
                </div>

                {/* Barra de progresso */}
                {selectedInvoice.totalAmount > 0 && (
                  <div>
                    <div className="h-2 rounded-full bg-line overflow-hidden">
                      <div
                        className={cn(
                          "h-2 rounded-full transition-all",
                          selectedInvoice.status === "paid" ? "bg-positive" : "bg-brand"
                        )}
                        style={{
                          width: `${Math.min(100, (invoiceSettled(selectedInvoice) / selectedInvoice.totalAmount) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs">
                      <span className="text-fg-muted">
                        {selectedInvoice.paidAmount > 0
                          ? `${formatCurrency(selectedInvoice.paidAmount)} pago`
                          : "Nenhum pagamento registrado"}
                        {selectedInvoice.financedAmount > 0 &&
                          ` · ${formatCurrency(selectedInvoice.financedAmount)} parcelado`}
                      </span>
                      {selectedInvoice.status !== "paid" && invoiceOutstanding(selectedInvoice) > 0 && (
                        <span className="text-warning">
                          falta {formatCurrency(invoiceOutstanding(selectedInvoice))}
                        </span>
                      )}
                      {selectedInvoice.status === "paid" && (
                        <span className="flex items-center gap-1 text-positive">
                          <CheckCircle2 size={11} /> Paga
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Botão pagar */}
                {selectedInvoice.status !== "paid" && selectedInvoice.totalAmount > 0 && (
                  <Button onClick={() => openPay(selectedInvoice)} className="w-full">
                    <DollarSign size={15} /> Pagar fatura
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line py-10">
              <Receipt size={28} className="text-fg-muted" />
              <p className="text-sm text-fg-muted">Sem fatura para este mês.</p>
            </div>
          )}

          {/* Lista de lançamentos */}
          {selectedInvoice && (
            <div className={cn("transition-opacity duration-200", txLoading && "opacity-50")}>
              {/* Totais — acima da lista */}
              {transactions.length > 0 && (() => {
                const totalFatura = transactions.reduce((s, t) => s + t.amount, 0);
                const totalReceber = transactions.filter((t) => t.isReceivable).reduce((s, t) => s + t.amount, 0);
                const totalMeu = totalFatura - totalReceber;
                return (
                  <div className="mb-3 grid grid-cols-3 gap-2">
                    {[
                      { label: "Total da fatura", value: totalFatura, color: "text-fg" },
                      { label: "A receber",        value: totalReceber, color: "text-warning" },
                      { label: "Total meu",        value: totalMeu,    color: "text-brand-soft" },
                    ].map((stat) => (
                      <div key={stat.label} className="flex flex-col gap-0.5 rounded-xl border border-line bg-card p-3">
                        <p className="text-[11px] text-fg-muted">{stat.label}</p>
                        <p className={cn("text-sm font-bold tabular-nums", stat.color)}>
                          {formatCurrency(stat.value)}
                        </p>
                      </div>
                    ))}
                  </div>
                );
              })()}

              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold text-fg">Lançamentos</p>
                {transactions.length > 0 && (
                  <span className="text-xs text-fg-muted">
                    {transactions.length} item{transactions.length !== 1 ? "s" : ""}
                  </span>
                )}
              </div>

              {!txLoading && transactions.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line py-10">
                  <Receipt size={28} className="text-fg-muted" />
                  <p className="text-sm text-fg-muted">Nenhum lançamento nesta fatura.</p>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-line overflow-hidden">
                    {groupedTxs.map(([date, txList], groupIdx) => (
                      <div key={date}>
                        <div className={cn(
                          "px-4 py-2 bg-canvas/60",
                          groupIdx > 0 && "border-t border-line"
                        )}>
                          <p className="text-xs font-semibold capitalize text-fg-muted">
                            {new Date(date + "T12:00:00").toLocaleDateString("pt-BR", {
                              weekday: "long", day: "numeric", month: "long",
                            })}
                          </p>
                        </div>
                        <div className="divide-y divide-line/50">
                          {txList.map((tx) => (
                            <div
                              key={tx.id}
                              className="flex items-center gap-3 px-4 py-3.5 hover:bg-hover/30 transition-colors"
                            >
                              <div
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                                style={tx.category
                                  ? { background: `${tx.category.color}20` }
                                  : { background: tokenRgb("raised") }}
                              >
                                {tx.category?.icon ? (
                                  <span className="text-base leading-none">{tx.category.icon}</span>
                                ) : tx.category ? (
                                  <Tag size={14} style={{ color: tx.category.color }} />
                                ) : (
                                  <Receipt size={14} className="text-fg-muted" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="truncate text-sm font-medium leading-snug text-fg">
                                    {tx.description}
                                  </p>
                                  {tx.isReceivable && (
                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warning-muted px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                                      ↩ a receber
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  {tx.category && (
                                    <span className="text-xs font-medium" style={{ color: tx.category.color }}>
                                      {tx.category.name}
                                    </span>
                                  )}
                                  {tx.isReceivable && tx.debtorName && (
                                    <span className="text-xs text-warning">{tx.debtorName}</span>
                                  )}
                                  {tx.installmentNumber && tx.totalInstallments && (
                                    <span className="rounded bg-canvas px-1.5 py-0.5 text-[11px] text-fg-secondary">
                                      {tx.installmentNumber}/{tx.totalInstallments}x
                                    </span>
                                  )}
                                </div>
                              </div>
                              <p className={cn(
                                "shrink-0 text-sm font-bold tabular-nums",
                                tx.isReceivable ? "text-warning" : "text-negative"
                              )}>
                                {formatCurrency(tx.amount)}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                </>
              )}
            </div>
          )}
        </div>
      )}

      <PayInvoiceModal
        invoice={payingInvoice}
        accounts={accounts}
        onClose={() => setPayingInvoice(null)}
      />
    </div>
  );
}
