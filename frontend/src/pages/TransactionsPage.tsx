import { useMutation, useQuery } from "@apollo/client";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Plus, Trash2, Pencil, ArrowLeftRight, Search,
  CreditCard as CreditCardIcon, RefreshCw, ChevronLeft, ChevronRight,
  Tag, TrendingUp, TrendingDown, Minus,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { TransactionModal } from "@/components/transactions/TransactionModal";
import {
  TRANSACTIONS_QUERY,
  DELETE_TRANSACTION_MUTATION,
} from "@/graphql/queries/transactions";
import {
  cn, formatCurrency, roundMoney,
} from "@/lib/utils";
import type { Transaction } from "@/types";
import { tokenRgb } from "@/lib/theme";

// ── Helpers ────────────────────────────────────────────────────────────────

function formatDayHeader(dateStr: string) {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
}

function currentYearMonth() {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function formatMonthLabel(year: number, month: number) {
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

function monthISORangeDates(year: number, month: number) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const lastDay = new Date(year, month, 0).getDate();
  return {
    dateFrom: `${year}-${pad(month)}-01`,
    dateTo: `${year}-${pad(month)}-${lastDay}`,
  };
}

// ── Component ──────────────────────────────────────────────────────────────

export function TransactionsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [navMonth, setNavMonth] = useState(currentYearMonth);

  // Debounce da busca: espera 400ms após o último caractere antes de disparar a query
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const { dateFrom, dateTo } = monthISORangeDates(navMonth.year, navMonth.month);

  const { data: txData, loading } = useQuery<{ transactions: Transaction[] }>(TRANSACTIONS_QUERY, {
    variables: {
      filters: {
        dateFrom,
        dateTo,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(typeFilter ? { transactionType: typeFilter } : {}),
      },
      limit: 200,
      offset: 0,
    },
    // Um lançamento pode ter sido criado em outra tela (modal rápido) enquanto
    // esta página estava desmontada — sempre busca de novo ao entrar, em vez
    // de confiar só no cache.
    fetchPolicy: "cache-and-network",
  });


  const transactions = txData?.transactions ?? [];

  const [deleteTransaction, { loading: deleting }] = useMutation(DELETE_TRANSACTION_MUTATION, {
    refetchQueries: "active",
    onCompleted: () => { toast.success("Lançamento removido!"); setDeleteId(null); },
    onError: (e) => toast.error(e.message),
  });

  function openCreate() {
    setEditing(null);
    setModalOpen(true);
  }

  // Acesso rápido "+" da Navbar/BottomNav: abre o modal de criação já ao chegar na página
  useEffect(() => {
    if ((location.state as { openCreate?: boolean } | null)?.openCreate) {
      openCreate();
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function openEdit(t: Transaction) {
    setEditing(t);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
  }

  // Navegação de mês
  function prevMonth() {
    setNavMonth(({ year, month }) => {
      const m = month - 1;
      return m === 0 ? { year: year - 1, month: 12 } : { year, month: m };
    });
  }
  function nextMonth() {
    setNavMonth(({ year, month }) => {
      const m = month + 1;
      return m === 13 ? { year: year + 1, month: 1 } : { year, month: m };
    });
  }

  // Agrupamento por data
  const grouped = transactions.reduce<Record<string, Transaction[]>>((acc, t) => {
    if (!acc[t.date]) acc[t.date] = [];
    acc[t.date].push(t);
    return acc;
  }, {});
  const sortedDates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  const totalIncome = roundMoney(transactions.filter(t => t.transactionType === "income").reduce((s, t) => roundMoney(s + t.amount), 0));
  const totalExpense = roundMoney(transactions.filter(t => t.transactionType === "expense").reduce((s, t) => roundMoney(s + t.amount), 0));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-fg sm:text-2xl">Lançamentos</h1>
          <p className="mt-1 text-sm text-fg-secondary">{transactions.length} neste mês</p>
        </div>
        <Button onClick={openCreate} className="w-full sm:w-auto">
          <Plus size={16} /> Novo lançamento
        </Button>
      </div>

      {/* Navegação de mês + resumo */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <button onClick={prevMonth} aria-label="Mês anterior" className="tap-target flex h-8 w-8 items-center justify-center rounded-lg text-fg-secondary hover:bg-hover hover:text-fg transition-colors">
            <ChevronLeft size={16} />
          </button>
          <span className="text-sm font-semibold first-letter:uppercase text-fg">
            {formatMonthLabel(navMonth.year, navMonth.month)}
          </span>
          <button onClick={nextMonth} aria-label="Próximo mês" className="tap-target flex h-8 w-8 items-center justify-center rounded-lg text-fg-secondary hover:bg-hover hover:text-fg transition-colors">
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-card p-2.5 sm:p-3">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-positive-muted">
              <TrendingUp size={13} className="text-positive" />
            </div>
            <p className="text-[11px] text-fg-muted">Receitas</p>
            <p className="whitespace-nowrap text-[13px] font-bold tracking-tight tabular-nums text-positive sm:text-sm">{formatCurrency(totalIncome)}</p>
          </div>
          <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-card p-2.5 sm:p-3">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-negative-muted">
              <TrendingDown size={13} className="text-negative" />
            </div>
            <p className="text-[11px] text-fg-muted">Despesas</p>
            <p className="whitespace-nowrap text-[13px] font-bold tracking-tight tabular-nums text-negative sm:text-sm">{formatCurrency(totalExpense)}</p>
          </div>
          <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-card p-2.5 sm:p-3">
            <div className={cn(
              "flex h-6 w-6 items-center justify-center rounded-lg",
              roundMoney(totalIncome - totalExpense) >= 0 ? "bg-brand-muted" : "bg-negative-muted"
            )}>
              <Minus size={13} className={roundMoney(totalIncome - totalExpense) >= 0 ? "text-brand-soft" : "text-negative"} />
            </div>
            <p className="text-[11px] text-fg-muted">Saldo</p>
            <p className={cn(
              "whitespace-nowrap text-[13px] font-bold tracking-tight tabular-nums sm:text-sm",
              roundMoney(totalIncome - totalExpense) >= 0 ? "text-brand-soft" : "text-negative"
            )}>
              {formatCurrency(roundMoney(totalIncome - totalExpense))}
            </p>
          </div>
        </div>
      </div>

      {/* Filtros */}
      <Card padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar lançamentos..."
              className="h-9 w-full rounded-lg border border-line bg-canvas pl-9 pr-3 text-base sm:text-sm text-fg placeholder:text-fg-muted focus:border-brand-soft focus:outline-none"
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            {[
              { value: "", label: "Todos" },
              { value: "income", label: "Receitas" },
              { value: "expense", label: "Despesas" },
              { value: "transfer", label: "Transferências" },
            ].map((tab) => (
              <button
                key={tab.value}
                onClick={() => setTypeFilter(tab.value)}
                className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-0 ${
                  typeFilter === tab.value
                    ? "bg-brand text-brand-fg"
                    : "bg-canvas text-fg-secondary hover:text-fg border border-line"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Lista */}
      {loading ? (
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-card" />)}
        </div>
      ) : transactions.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-16">
          <ArrowLeftRight size={40} className="text-fg-muted" />
          <p className="text-sm text-fg-muted">Nenhum lançamento em {formatMonthLabel(navMonth.year, navMonth.month)}.</p>
          <Button onClick={openCreate}><Plus size={16} /> Novo lançamento</Button>
        </Card>
      ) : (
        <div className="space-y-6">
          {sortedDates.map((dateKey) => {
            const dayTotal = roundMoney(grouped[dateKey].reduce((sum, t) => {
              if (t.transactionType === "income") return roundMoney(sum + t.amount);
              if (t.transactionType === "expense") return roundMoney(sum - t.amount);
              return sum;
            }, 0));

            return (
              <div key={dateKey}>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold first-letter:uppercase text-fg-muted">
                    {formatDayHeader(dateKey)}
                  </p>
                  <span className={`text-xs font-semibold tabular-nums ${dayTotal >= 0 ? "text-positive" : "text-negative"}`}>
                    {dayTotal >= 0 ? "+" : ""}{formatCurrency(dayTotal)}
                  </span>
                </div>
                <div className="rounded-xl border border-line overflow-hidden divide-y divide-line/60">
                  {grouped[dateKey].map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center gap-3 bg-card px-3 py-3.5 sm:px-4 hover:bg-hover/30 transition-colors group"
                    >
                      {/* Ícone — categoria tem prioridade */}
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                        style={
                          t.category
                            ? { background: `${t.category.color}20` }
                            : { background: tokenRgb("raised") }
                        }
                      >
                        {t.category?.icon ? (
                          <span className="text-base leading-none">{t.category.icon}</span>
                        ) : t.category ? (
                          <Tag size={14} style={{ color: t.category.color }} />
                        ) : t.creditCard ? (
                          <CreditCardIcon size={14} className="text-brand-soft" />
                        ) : t.recurrence ? (
                          <RefreshCw size={14} className="text-brand-soft" />
                        ) : (
                          <ArrowLeftRight size={14} className="text-fg-secondary" />
                        )}
                      </div>

                      {/* Conteúdo */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-medium text-fg leading-tight line-clamp-2 break-words sm:line-clamp-1">{t.description}</p>
                              {t.totalInstallments && t.totalInstallments > 1 && (
                                <span className="rounded bg-canvas px-1.5 py-0.5 text-xs text-fg-secondary shrink-0">
                                  {t.installmentNumber}/{t.totalInstallments}x
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                              {t.account && <span className="text-xs text-fg-muted">{t.account.name}</span>}
                              {t.transferAccount && (
                                <span className="text-xs text-fg-muted">→ {t.transferAccount.name}</span>
                              )}
                              {t.creditCard && (
                                <span className="text-xs text-fg-muted flex items-center gap-1">
                                  <CreditCardIcon size={10} />{t.creditCard.name}
                                </span>
                              )}
                              {t.isReceivable && t.debtorName && (
                                <span className="text-xs text-warning">↩ {t.debtorName}</span>
                              )}
                              {t.category && (
                                <span
                                  className="text-xs font-medium"
                                  style={{ color: t.category.color }}
                                >
                                  {t.category.name}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end sm:flex-row sm:items-center sm:gap-1">
                            <p className={cn(
                              "text-sm font-bold tabular-nums whitespace-nowrap sm:mr-1",
                              t.transactionType === "income" ? "text-positive"
                              : t.transactionType === "expense" ? "text-negative"
                              : "text-info"
                            )}>
                              {t.transactionType === "income" ? "+" : t.transactionType === "expense" ? "−" : ""}
                              {formatCurrency(t.amount)}
                            </p>
                            {/* No celular as ações ficam abaixo do valor, liberando largura para a descrição */}
                            <div className="-mb-2 -mr-2 flex sm:m-0 sm:gap-1">
                              <button
                                onClick={() => openEdit(t)}
                                aria-label={`Editar ${t.description}`}
                                className="tap-target rounded-lg p-1.5 text-fg-muted hover:bg-hover hover:text-fg transition-colors sm:opacity-0 sm:group-hover:opacity-100"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                onClick={() => setDeleteId(t.id)}
                                aria-label={`Excluir ${t.description}`}
                                className="tap-target rounded-lg p-1.5 text-fg-muted hover:bg-negative-muted hover:text-negative transition-colors sm:opacity-0 sm:group-hover:opacity-100"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de criação/edição (mesmo formulário do botão "+") */}
      <TransactionModal open={modalOpen} onClose={closeModal} transaction={editing} />

      {/* Modal de confirmação de exclusão */}
      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Excluir lançamento" size="sm">
        <p className="text-sm text-fg-secondary">
          Tem certeza que deseja excluir este lançamento? O saldo será recalculado.
        </p>
        <div className="mt-4 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancelar</Button>
          <Button
            variant="danger"
            loading={deleting}
            onClick={() => deleteId && deleteTransaction({ variables: { id: deleteId } })}
          >
            Excluir
          </Button>
        </div>
      </Modal>
    </div>
  );
}
