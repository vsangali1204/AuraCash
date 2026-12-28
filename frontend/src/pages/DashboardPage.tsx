import { useQuery } from "@apollo/client";
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { TrendingUp, TrendingDown, Wallet, ArrowLeftRight, Users, CreditCard, RefreshCw, Calculator, ChevronLeft, ChevronRight, Bell, Layers, TriangleAlert } from "lucide-react";

import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { PendingRecurrencesModal } from "@/components/PendingRecurrencesModal";
import { DASHBOARD_SUMMARY_QUERY, TRANSACTIONS_QUERY, PENDING_RECURRENCES_QUERY, INSTALLMENTS_BY_MONTH_QUERY } from "@/graphql/queries/transactions";
import { ACCOUNTS_QUERY } from "@/graphql/queries/accounts";
import { RECURRENCES_QUERY } from "@/graphql/queries/recurrences";
import { RECEIVABLE_SUMMARY_QUERY } from "@/graphql/queries/receivables";
import { chartTheme, tokenHex, tokenRgb } from "@/lib/theme";
import { formatCurrency, formatDate, formatMonthYear, roundMoney, TRANSACTION_TYPE_LABELS } from "@/lib/utils";
import type { Account, DashboardSummary, InstallmentMonthSummary, Recurrence, ReceivableSummary, Transaction } from "@/types";

const DASHBOARD_MONTH_KEY = "auracash-dashboard-month";

function getInitialMonth() {
  try {
    const saved = localStorage.getItem(DASHBOARD_MONTH_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.year && parsed.month) return parsed as { year: number; month: number };
    }
  } catch {}
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function DashboardPage() {
  const { grid, axisTick, income, expense, tooltip: TOOLTIP_STYLE } = chartTheme();
  const [navMonth, setNavMonth] = useState(getInitialMonth);
  const [pendingModalOpen, setPendingModalOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem(DASHBOARD_MONTH_KEY, JSON.stringify(navMonth));
  }, [navMonth]);

  function prevMonth() {
    setNavMonth(({ year, month }) =>
      month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 }
    );
  }
  function nextMonth() {
    setNavMonth(({ year, month }) =>
      month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 }
    );
  }

  // cache-and-network nas queries visíveis "acima da dobra": um lançamento
  // criado em outra tela (modal rápido) não deve exigir F5 pra aparecer aqui.
  const { data: summaryData, loading: summaryLoading } = useQuery<{ dashboardSummary: DashboardSummary }>(
    DASHBOARD_SUMMARY_QUERY,
    { variables: { year: navMonth.year, month: navMonth.month }, fetchPolicy: "cache-and-network" }
  );

  const prevNavMonth = navMonth.month === 1
    ? { year: navMonth.year - 1, month: 12 }
    : { year: navMonth.year, month: navMonth.month - 1 };

  const { data: prevSummaryData } = useQuery<{ dashboardSummary: DashboardSummary }>(
    DASHBOARD_SUMMARY_QUERY,
    { variables: { year: prevNavMonth.year, month: prevNavMonth.month } }
  );

  const { data: accountsData } = useQuery<{ accounts: Account[] }>(ACCOUNTS_QUERY, {
    fetchPolicy: "cache-and-network",
  });
  const { data: txData } = useQuery<{ transactions: Transaction[] }>(TRANSACTIONS_QUERY, {
    variables: { limit: 8, offset: 0 },
    fetchPolicy: "cache-and-network",
  });
  const { data: recData } = useQuery<{ recurrences: Recurrence[] }>(RECURRENCES_QUERY, {
    variables: { activeOnly: true },
  });
  const { data: receivablesData } = useQuery<{ receivableSummary: ReceivableSummary[] }>(RECEIVABLE_SUMMARY_QUERY, {
    fetchPolicy: "cache-and-network",
  });
  const { data: pendingData } = useQuery<{ pendingRecurrences: Transaction[] }>(PENDING_RECURRENCES_QUERY);
  const { data: installmentsData } = useQuery<{ installmentsByMonth: InstallmentMonthSummary[] }>(INSTALLMENTS_BY_MONTH_QUERY);

  const summary = summaryData?.dashboardSummary;
  const prevSummary = prevSummaryData?.dashboardSummary;
  const installmentsByMonth = installmentsData?.installmentsByMonth ?? [];
  const accounts = accountsData?.accounts ?? [];
  const transactions = txData?.transactions ?? [];
  const recurrences = (recData?.recurrences ?? []).filter((r) => r.isActive && r.nextExecutionDate);
  const receivables = receivablesData?.receivableSummary ?? [];
  const pendingRecurrences = pendingData?.pendingRecurrences ?? [];
  const pendingCount = summary?.pendingRecurrencesCount ?? pendingRecurrences.length;
  const totalReceivable = roundMoney(receivables.reduce((s, r) => roundMoney(s + r.pendingAmount), 0));

  const projectedIn = (summary?.futureIncomeAmount ?? 0) + (summary?.monthReceivable ?? 0) + (summary?.recurrenceIncomeAmount ?? 0);
  const projectedOut = (summary?.pendingInvoicesAmount ?? 0) + (summary?.futureExpensesAmount ?? 0) + (summary?.recurrenceExpensesAmount ?? 0) + (summary?.recurrenceCreditPendingAmount ?? 0);

  const monthLabel = new Date(navMonth.year, navMonth.month - 1, 1)
    .toLocaleString("pt-BR", { month: "long", year: "numeric" });

  // Num mês futuro o saldo de partida não é o extrato de hoje: é o que o backend
  // projeta ter sobrado do mês anterior (zero, se aquele mês fechar no vermelho).
  const now = new Date();
  const isFutureMonth =
    navMonth.year > now.getFullYear() ||
    (navMonth.year === now.getFullYear() && navMonth.month > now.getMonth() + 1);
  const prevMonthLabel = new Date(prevNavMonth.year, prevNavMonth.month - 1, 1)
    .toLocaleString("pt-BR", { month: "long" });
  const balanceHistory = summary?.balanceHistory ?? [];
  const expenseByCategory = summary?.expenseByCategory ?? [];

  function calcTrend(current: number | undefined, previous: number | undefined) {
    if (current == null || previous == null || previous === 0) return null;
    const pct = ((current - previous) / Math.abs(previous)) * 100;
    if (Math.abs(pct) < 0.5) return null;
    return { pct: Math.abs(pct), dir: pct > 0 ? "up" : "down" } as const;
  }

  return (
    <div className="space-y-6">
      {pendingCount > 0 && (
        <button
          onClick={() => setPendingModalOpen(true)}
          className="w-full flex items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning-muted px-4 py-3 text-left hover:border-warning/60 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning-muted text-warning">
              <Bell size={15} />
            </div>
            <div>
              <p className="text-sm font-semibold text-warning">
                {pendingCount} recorrência{pendingCount > 1 ? "s" : ""} aguardando confirmação
              </p>
              <p className="text-xs text-warning">Clique para revisar e confirmar os lançamentos do dia</p>
            </div>
          </div>
          <span className="text-xs font-medium text-warning shrink-0">Ver →</span>
        </button>
      )}

      <PageHeader
        eyebrow="Visão geral"
        title="Sua vida financeira"
        description="Acompanhe o que entrou, o que ainda sai e como o mês deve terminar."
        action={<div className="flex items-center gap-1 rounded-xl border border-line bg-card p-1">
          <button
            onClick={prevMonth}
            aria-label="Mês anterior"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-fg-secondary hover:bg-hover hover:text-fg transition-colors"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="min-w-[140px] text-center text-sm font-medium text-fg-secondary first-letter:uppercase">
            {monthLabel}
          </span>
          <button
            onClick={nextMonth}
            aria-label="Próximo mês"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-fg-secondary hover:bg-hover hover:text-fg transition-colors"
          >
            <ChevronRight size={16} />
          </button>
        </div>}
      />

      {!summaryLoading && (summary?.projectedBalance ?? 0) < 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-negative/25 bg-negative-muted p-4">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-negative-muted text-negative"><TriangleAlert size={17} /></div>
          <div>
            <p className="text-sm font-semibold text-negative">Atenção ao saldo projetado</p>
            <p className="mt-0.5 text-sm leading-6 text-negative">Considerando as entradas e compromissos conhecidos, o mês pode terminar em {formatCurrency(summary?.projectedBalance ?? 0)}.</p>
          </div>
        </div>
      )}


      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <SummaryCard
          label={isFutureMonth ? "Saldo previsto no início" : "Saldo Total"}
          value={summaryLoading ? null : (summary?.totalBalance ?? 0)}
          icon={<Wallet size={18} />}
          color="brand"
          trend={calcTrend(summary?.totalBalance, prevSummary?.totalBalance)}
          trendPositiveIsGood
        />
        <SummaryCard
          label="Receitas do mês"
          value={summaryLoading ? null : (summary?.monthIncome ?? 0)}
          icon={<TrendingUp size={18} />}
          color="positive"
          trend={calcTrend(summary?.monthIncome, prevSummary?.monthIncome)}
          trendPositiveIsGood
        />
        <SummaryCard
          label="Despesas do mês"
          value={summaryLoading ? null : (summary?.monthExpense ?? 0)}
          icon={<TrendingDown size={18} />}
          color="negative"
          trend={calcTrend(summary?.monthExpense, prevSummary?.monthExpense)}
          trendPositiveIsGood={false}
        />
        <SummaryCard
          label="A Receber"
          value={summaryLoading ? null : totalReceivable}
          icon={<Users size={18} />}
          color="warning"
        />
      </div>

      {/* Month projection */}
      <Card>
        <div className="flex items-center gap-2 mb-4">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-muted text-brand-soft">
            <Calculator size={15} />
          </div>
          <h2 className="text-sm font-semibold text-fg">Projeção do Mês</h2>
        </div>
        {summaryLoading ? (
          <div className="space-y-3"><Skeleton className="h-5 w-44" /><Skeleton className="h-16 w-full" /><Skeleton className="h-5 w-2/3" /></div>
        ) : (
          <div>
            {/* Ponto de partida */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-line">
              <div>
                <span className="text-sm text-fg-secondary">
                  {isFutureMonth ? "Saldo de partida" : "Saldo atual em contas"}
                </span>
                {isFutureMonth && (
                  <p className="text-[11px] text-fg-muted">
                    O que sobra de {prevMonthLabel} — um mês que fecha negativo começa o seguinte em zero.
                  </p>
                )}
              </div>
              <span className="text-sm font-semibold text-fg">{formatCurrency(summary?.totalBalance ?? 0)}</span>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 sm:gap-0 py-4">
              {/* Entradas */}
              <div className="flex-1 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-positive mb-3">O que ainda entra</p>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs text-fg-muted">
                    <span className="h-1.5 w-1.5 rounded-full bg-positive" />Receitas agendadas
                  </span>
                  <span className="text-sm font-medium text-positive">+ {formatCurrency(summary?.futureIncomeAmount ?? 0)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs text-fg-muted">
                    <span className="h-1.5 w-1.5 rounded-full bg-brand-soft" />Recorrências (salário etc.)
                  </span>
                  <span className="text-sm font-medium text-brand-soft">+ {formatCurrency(summary?.recurrenceIncomeAmount ?? 0)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs text-fg-muted">
                    <span className="h-1.5 w-1.5 rounded-full bg-info" />Cobranças a receber
                  </span>
                  <span className="text-sm font-medium text-info">+ {formatCurrency(summary?.monthReceivable ?? 0)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-line/60 pt-2 mt-1">
                  <span className="text-xs font-semibold text-fg-secondary">Total de entradas</span>
                  <span className="text-sm font-bold text-positive">+ {formatCurrency(projectedIn)}</span>
                </div>
              </div>

              {/* Divider */}
              <div className="hidden sm:block w-px bg-line mx-6" />
              <div className="block sm:hidden h-px bg-line" />

              {/* Saídas */}
              <div className="flex-1 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-negative mb-3">O que ainda sai</p>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs text-fg-muted">
                    <span className="h-1.5 w-1.5 rounded-full bg-warning" />Faturas de cartão
                  </span>
                  <span className="text-sm font-medium text-warning">− {formatCurrency(summary?.pendingInvoicesAmount ?? 0)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs text-fg-muted">
                    <span className="h-1.5 w-1.5 rounded-full bg-negative" />Boletos
                  </span>
                  <span className="text-sm font-medium text-negative">− {formatCurrency((summary?.futureExpensesAmount ?? 0) + (summary?.recurrenceExpensesAmount ?? 0))}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs text-fg-muted">
                    <span className="h-1.5 w-1.5 rounded-full bg-brand-soft" />Recorrências no crédito não lançadas
                  </span>
                  <span className="text-sm font-medium text-brand-soft">− {formatCurrency(summary?.recurrenceCreditPendingAmount ?? 0)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-line/60 pt-2 mt-1">
                  <span className="text-xs font-semibold text-fg-secondary">Total de saídas</span>
                  <span className="text-sm font-bold text-negative">− {formatCurrency(projectedOut)}</span>
                </div>
              </div>
            </div>

            {/* Resultado */}
            <div className="flex items-center justify-between border-t border-line pt-3">
              <div>
                <span className="text-sm font-semibold text-fg">Saldo estimado fim do mês</span>
                <p className="text-[11px] text-fg-muted">
                  {formatCurrency(summary?.totalBalance ?? 0)} <span className="text-positive">+ {formatCurrency(projectedIn)}</span> <span className="text-negative">− {formatCurrency(projectedOut)}</span>
                </p>
              </div>
              <span className={`text-lg font-bold ${(summary?.projectedBalance ?? 0) >= 0 ? "text-brand-soft" : "text-negative"}`}>
                {formatCurrency(summary?.projectedBalance ?? 0)}
              </span>
            </div>
          </div>
        )}
      </Card>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Balance history bar */}
        <Card className="xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-fg">Receitas vs Despesas (12 meses)</h2>
            <Link to="/reports"><Button variant="ghost" size="sm">Ver relatórios</Button></Link>
          </div>
          {balanceHistory.length === 0 ? (
            <div className="flex h-44 items-center justify-center">
              <p className="text-sm text-fg-muted">Sem dados suficientes.</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={176}>
              <BarChart data={balanceHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} />
                <XAxis dataKey="month" tick={{ ...axisTick, fontSize: 10 }} tickFormatter={(v) => formatMonthYear(v)} />
                <YAxis tick={{ ...axisTick, fontSize: 10 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => formatCurrency(v)} />
                <Bar dataKey="income" name="Receitas" fill={income} radius={[3, 3, 0, 0]} />
                <Bar dataKey="expense" name="Despesas" fill={expense} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        {/* Expense by category pie */}
        <Card>
          <h2 className="mb-4 text-sm font-semibold text-fg">Despesas por categoria</h2>
          {expenseByCategory.length === 0 ? (
            <div className="flex h-44 items-center justify-center">
              <p className="text-sm text-fg-muted text-center">Sem despesas com categoria este mês.</p>
            </div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={120}>
                <PieChart>
                  <Pie data={expenseByCategory} dataKey="total" nameKey="categoryName" cx="50%" cy="50%" outerRadius={55} innerRadius={32}>
                    {expenseByCategory.map((e, i) => <Cell key={i} fill={e.categoryColor} stroke={tokenRgb("card")} />)}
                  </Pie>
                  <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => formatCurrency(v)} />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-3 space-y-1.5">
                {expenseByCategory.slice(0, 4).map((item, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: item.categoryColor }} />
                      <span className="text-xs text-fg-secondary truncate max-w-[120px]">{item.categoryName}</span>
                    </div>
                    <span className="text-xs text-fg">{item.percentage.toFixed(0)}%</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Accounts */}
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-fg">Contas</h2>
            <Link to="/accounts"><Button variant="ghost" size="sm">Ver todas</Button></Link>
          </div>
          {accounts.length === 0 ? (
            <p className="text-sm text-fg-muted">Nenhuma conta cadastrada.</p>
          ) : (
            <div className="space-y-2">
              {accounts.map((account) => (
                <div key={account.id} className="flex items-center justify-between rounded-lg bg-canvas p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold"
                      style={{ backgroundColor: account.color + "33", color: account.color }}>
                      {account.name[0].toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-fg">{account.name}</p>
                      <p className="text-xs text-fg-muted">{account.bank || "—"}</p>
                    </div>
                  </div>
                  <p className={`text-sm font-semibold ${account.currentBalance >= 0 ? "text-positive" : "text-negative"}`}>
                    {formatCurrency(account.currentBalance)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Recent transactions */}
        <Card className="xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-fg">Últimos lançamentos</h2>
            <Link to="/transactions"><Button variant="ghost" size="sm">Ver todos</Button></Link>
          </div>
          {transactions.length === 0 ? (
            <p className="text-sm text-fg-muted">Nenhum lançamento registrado.</p>
          ) : (
            <div className="space-y-1">
              {transactions.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-lg p-2.5 hover:bg-canvas transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: (t.category?.color ?? tokenHex("brand-soft")) + "22", color: t.category?.color ?? tokenHex("brand-soft") }}>
                      <ArrowLeftRight size={13} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-fg leading-tight">{t.description}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <p className="text-xs text-fg-muted">{formatDate(t.date)}</p>
                        {t.creditCard && <span className="text-xs text-fg-muted flex items-center gap-1"><CreditCard size={10} />{t.creditCard.name}</span>}
                        {t.category && (
                          <span className="inline-block rounded-full px-1.5 py-0.5 text-xs font-medium"
                            style={{ backgroundColor: t.category.color + "22", color: t.category.color }}>
                            {t.category.name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className={`text-sm font-semibold ${t.transactionType === "income" ? "text-positive" : t.transactionType === "expense" ? "text-negative" : "text-info"}`}>
                      {t.transactionType === "income" ? "+" : t.transactionType === "expense" ? "−" : ""}
                      {formatCurrency(t.amount)}
                    </p>
                    <Badge variant={t.transactionType === "income" ? "income" : t.transactionType === "expense" ? "expense" : "transfer"}>
                      {TRANSACTION_TYPE_LABELS[t.transactionType]}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <PendingRecurrencesModal
        transactions={pendingRecurrences}
        isOpen={pendingModalOpen}
        onClose={() => setPendingModalOpen(false)}
        dashboardVars={navMonth}
      />

      {/* Upcoming recurrences + receivables */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Upcoming recurrences */}
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-fg">Próximas recorrências</h2>
            <Link to="/recurrences"><Button variant="ghost" size="sm">Ver todas</Button></Link>
          </div>
          {recurrences.length === 0 ? (
            <p className="text-sm text-fg-muted">Nenhuma recorrência ativa.</p>
          ) : (
            <div className="space-y-2">
              {recurrences.slice(0, 5).map((rec) => (
                <div key={rec.id} className="flex items-center justify-between rounded-lg bg-canvas p-3">
                  <div className="flex items-center gap-2">
                    <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${rec.recurrenceType === "income" ? "bg-positive-muted text-positive" : "bg-negative-muted text-negative"}`}>
                      <RefreshCw size={13} />
                    </div>
                    <div>
                      <p className="text-sm text-fg">{rec.description}</p>
                      {rec.nextExecutionDate && (
                        <p className="text-xs text-fg-muted">Próxima: {formatDate(rec.nextExecutionDate)}</p>
                      )}
                    </div>
                  </div>
                  <p className={`text-sm font-semibold ${rec.recurrenceType === "income" ? "text-positive" : "text-negative"}`}>
                    {formatCurrency(rec.amount)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* A receber */}
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-fg">A receber</h2>
            <Link to="/receivables"><Button variant="ghost" size="sm">Ver todos</Button></Link>
          </div>
          {receivables.length === 0 ? (
            <p className="text-sm text-fg-muted">Nenhum valor a receber pendente.</p>
          ) : (
            <div className="space-y-2">
              {receivables.slice(0, 5).map((r) => {
                const pct = r.totalAmount > 0 ? (r.receivedAmount / r.totalAmount) * 100 : 0;
                return (
                  <div key={r.debtorName} className="rounded-lg bg-canvas p-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-warning-muted text-warning text-xs font-bold">
                          {r.debtorName[0].toUpperCase()}
                        </div>
                        <p className="text-sm text-fg">{r.debtorName}</p>
                      </div>
                      <p className="text-sm font-semibold text-warning">{formatCurrency(r.pendingAmount)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-line">
                        <div className="h-1.5 rounded-full bg-warning" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs text-fg-muted">{pct.toFixed(0)}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Parcelas futuras */}
        {installmentsByMonth.length > 0 && (
          <Card className="xl:col-span-3">
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-muted text-brand-soft">
                <Layers size={15} />
              </div>
              <h2 className="text-sm font-semibold text-fg">Compromissos futuros de parcelas</h2>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
              {installmentsByMonth.slice(0, 6).map((item) => (
                <div key={item.month} className="rounded-lg border border-line bg-canvas p-3">
                  <p className="text-xs text-fg-muted capitalize">{formatMonthYear(item.month)}</p>
                  <p className="mt-1 text-sm font-bold text-brand-soft">{formatCurrency(item.total)}</p>
                  <p className="mt-0.5 text-xs text-fg-muted">{item.count} parcela{item.count !== 1 ? "s" : ""}</p>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

function SummaryCard({
  label, value, icon, color, trend, trendPositiveIsGood = true,
}: {
  label: string;
  value: number | null;
  icon: React.ReactNode;
  color: "brand" | "positive" | "negative" | "warning";
  trend?: { pct: number; dir: "up" | "down" } | null;
  trendPositiveIsGood?: boolean;
}) {
  const colorMap = {
    brand: { bg: "bg-brand-muted", text: "text-brand-soft", value: "text-brand-soft" },
    positive: { bg: "bg-positive-muted", text: "text-positive", value: "text-positive" },
    negative: { bg: "bg-negative-muted", text: "text-negative", value: "text-negative" },
    warning: { bg: "bg-warning-muted", text: "text-warning", value: "text-warning" },
  };
  const c = colorMap[color];

  const trendGood = trend ? (trendPositiveIsGood ? trend.dir === "up" : trend.dir === "down") : null;

  return (
    <Card interactive>
      <div className="flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium leading-snug text-fg-muted">{label}</p>
          {value === null ? (
            <Skeleton className="mt-2 h-6 w-24" />
          ) : (
            <p className={`mt-1 text-base sm:text-xl font-bold ${c.value}`}>{formatCurrency(value)}</p>
          )}
          {trend && (
            <p className={`mt-1 text-xs font-medium ${trendGood ? "text-positive" : "text-negative"}`}>
              {trend.dir === "up" ? "▲" : "▼"} {trend.pct.toFixed(1)}% vs mês ant.
            </p>
          )}
        </div>
        <div className={`ml-3 shrink-0 rounded-lg p-2 ${c.bg} ${c.text}`}>{icon}</div>
      </div>
    </Card>
  );
}
