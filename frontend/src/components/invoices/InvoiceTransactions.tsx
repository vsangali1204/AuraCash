import { useMemo, useState } from "react";
import { Receipt, Tag } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { tokenRgb } from "@/lib/theme";
import { cn, formatCurrency, roundMoney } from "@/lib/utils";
import type { Transaction } from "@/types";

type Filter = "all" | "receivable" | "mine";

/** Estorno (receita no cartão) abate a fatura, como em Invoice.total_amount no backend. */
function signedAmount(tx: Transaction) {
  return tx.transactionType === "income" ? -tx.amount : tx.amount;
}

function sum(list: Transaction[]) {
  return roundMoney(list.reduce((total, tx) => total + signedAmount(tx), 0));
}

function dayLabel(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
}

interface InvoiceTransactionsProps {
  transactions: Transaction[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}

/** Lançamentos da fatura por dia. Os totais "a receber" e "meu" também filtram a lista. */
export function InvoiceTransactions({ transactions, loading, failed, onRetry }: InvoiceTransactionsProps) {
  const [filter, setFilter] = useState<Filter>("all");

  const receivable = useMemo(() => transactions.filter((tx) => tx.isReceivable), [transactions]);
  const mine = useMemo(() => transactions.filter((tx) => !tx.isReceivable), [transactions]);

  // Sem nada a receber os botões de filtro somem: a lista volta a mostrar tudo.
  const visible = receivable.length === 0 || filter === "all" ? transactions : filter === "receivable" ? receivable : mine;

  const groups = useMemo(() => {
    const byDate = new Map<string, Transaction[]>();
    [...visible]
      .sort((a, b) => b.date.localeCompare(a.date))
      .forEach((tx) => byDate.set(tx.date, [...(byDate.get(tx.date) ?? []), tx]));
    return [...byDate.entries()];
  }, [visible]);

  if (failed && transactions.length === 0) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line py-10">
        <p className="text-sm text-fg-secondary">Não foi possível carregar os lançamentos.</p>
        <Button variant="secondary" onClick={onRetry}>Tentar de novo</Button>
      </div>
    );
  }

  if (loading && transactions.length === 0) {
    return (
      <div className="space-y-2" aria-hidden="true">
        {[...Array(4)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-card" />)}
      </div>
    );
  }

  const filters: { value: Filter; label: string; total: number; color: string }[] = [
    { value: "all", label: "Tudo", total: sum(transactions), color: "text-fg" },
    { value: "receivable", label: "A receber", total: sum(receivable), color: "text-warning" },
    { value: "mine", label: "Total meu", total: sum(mine), color: "text-brand-soft" },
  ];

  return (
    <section aria-label="Lançamentos da fatura" className={cn("transition-opacity duration-200", loading && "opacity-50")}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-fg">Lançamentos</h2>
        {visible.length > 0 && (
          <span className="text-xs text-fg-muted">
            {visible.length} {visible.length === 1 ? "item" : "itens"}
          </span>
        )}
      </div>

      {receivable.length > 0 && (
        <div role="group" aria-label="Filtrar lançamentos" className="mb-3 grid grid-cols-3 gap-2">
          {filters.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              aria-pressed={filter === f.value}
              className={cn(
                "flex min-h-14 min-w-0 flex-col justify-center gap-0.5 rounded-xl border px-2.5 py-2 text-left transition-colors sm:px-3",
                filter === f.value ? "border-brand-soft/50 bg-brand-muted" : "border-line bg-card hover:border-brand-soft/20"
              )}
            >
              <span className="text-[11px] text-fg-secondary">{f.label}</span>
              <span className={cn("whitespace-nowrap text-[13px] font-bold tracking-tight sm:text-sm", f.color)}>
                {formatCurrency(f.total)}
              </span>
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line py-10">
          <Receipt size={28} className="text-fg-muted" />
          <p className="text-sm text-fg-muted">Nenhum lançamento nesta fatura.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-card">
          {groups.map(([date, list], index) => (
            <div key={date}>
              <p
                className={cn(
                  "bg-canvas/60 px-3 py-1.5 text-xs font-semibold text-fg-muted first-letter:uppercase sm:px-4 sm:py-2",
                  index > 0 && "border-t border-line"
                )}
              >
                {dayLabel(date)}
              </p>
              <ul className="divide-y divide-line/50">
                {list.map((tx) => <TransactionRow key={tx.id} tx={tx} />)}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function TransactionRow({ tx }: { tx: Transaction }) {
  const isRefund = tx.transactionType === "income";
  const hasInstallments = !!tx.installmentNumber && !!tx.totalInstallments && tx.totalInstallments > 1;
  // O backend já grava "(3/10)" no fim da descrição das parcelas; aqui isso vira a etiqueta.
  const description = hasInstallments ? tx.description.replace(/\s+\(\d+\/\d+\)$/, "") : tx.description;

  return (
    <li className="flex items-center gap-3 px-3 py-3 transition-colors hover:bg-hover/30 sm:px-4">
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        style={{ background: tx.category ? `${tx.category.color}20` : tokenRgb("raised") }}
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
        <p className="line-clamp-2 break-words text-sm font-medium leading-snug text-fg">{description}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          {hasInstallments && (
            <span className="rounded bg-raised px-1.5 text-[11px] text-fg-secondary">
              {tx.installmentNumber}/{tx.totalInstallments}
            </span>
          )}
          {isRefund && <span className="text-positive">Estorno</span>}
          {tx.category && (
            <span className="font-medium" style={{ color: tx.category.color }}>{tx.category.name}</span>
          )}
          {tx.isReceivable && <span className="text-warning">↩ {tx.debtorName || "a receber"}</span>}
        </div>
      </div>
      <p
        className={cn(
          "shrink-0 whitespace-nowrap text-sm font-bold",
          isRefund ? "text-positive" : tx.isReceivable ? "text-warning" : "text-fg"
        )}
      >
        {isRefund && "+"}
        {formatCurrency(tx.amount)}
      </p>
    </li>
  );
}
