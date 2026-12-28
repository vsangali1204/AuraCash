import { useQuery } from "@apollo/client";
import { useState, useMemo } from "react";
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  AreaChart, Area,
} from "recharts";
import {
  TrendingUp, TrendingDown, DollarSign, CreditCard,
  ChevronLeft, ChevronRight, BarChart2, AlertCircle,
} from "lucide-react";

import { Card } from "@/components/ui/Card";
import { DASHBOARD_SUMMARY_QUERY, PAYMENT_METHOD_SUMMARY_QUERY } from "@/graphql/queries/transactions";
import { CREDIT_CARDS_QUERY, INVOICES_QUERY } from "@/graphql/queries/creditCards";
import { RECEIVABLE_SUMMARY_QUERY } from "@/graphql/queries/receivables";
import { formatCurrency, formatMonthYear, roundMoney } from "@/lib/utils";
import type { CreditCard as CreditCardType, DashboardSummary, Invoice, PaymentMethodSummary, ReceivableSummary } from "@/types";
import { chartTheme, tokenRgb } from "@/lib/theme";

const now = new Date();
const MONTHS_LABEL = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  debit: "Débito",
  pix: "PIX",
  cash: "Dinheiro",
  transfer: "Transferência",
  credit: "Crédito",
};

const TOOLTIP_STYLE = chartTheme().tooltip;

export function ReportsPage() {
  const { series } = chartTheme();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selectedCardId, setSelectedCardId] = useState<string>("");

  function prevMonth() {
    if (month === 1) { setYear(y => y - 1); setMonth(12); }
    else setMonth(m => m - 1);
  }
  function nextMonth() {
    if (month === 12) { setYear(y => y + 1); setMonth(1); }
    else setMonth(m => m + 1);
  }

  const { data: summaryData, loading: summaryLoading, error: summaryError } = useQuery<{ dashboardSummary: DashboardSummary }>(
    DASHBOARD_SUMMARY_QUERY, { variables: { year, month } }
  );

  const { data: cardsData, error: cardsError } = useQuery<{ creditCards: CreditCardType[] }>(CREDIT_CARDS_QUERY);
  const { data: invoicesData, error: invoicesError } = useQuery<{ invoices: Invoice[] }>(INVOICES_QUERY, {
    variables: { creditCardId: selectedCardId },
    skip: !selectedCardId,
  });
  const { data: receivablesData, error: receivablesError } = useQuery<{ receivableSummary: ReceivableSummary[] }>(RECEIVABLE_SUMMARY_QUERY);
  const { data: paymentMethodData, error: paymentMethodError } = useQuery<{ paymentMethodSummary: PaymentMethodSummary[] }>(
    PAYMENT_METHOD_SUMMARY_QUERY, { variables: { year, month } }
  );

  const hasError = !!(summaryError || cardsError || invoicesError || receivablesError || paymentMethodError);

  const summary = summaryData?.dashboardSummary;
  const cards = cardsData?.creditCards ?? [];
  const invoices = invoicesData?.invoices ?? [];
  const receivables = receivablesData?.receivableSummary ?? [];

  const balanceHistory = summary?.balanceHistory ?? [];
  const expenseByCategory = summary?.expenseByCategory ?? [];
  const incomeByCategory = summary?.incomeByCategory ?? [];
  const totalReceivable = roundMoney(receivables.reduce((s, r) => roundMoney(s + r.pendingAmount), 0));
  const paymentMethods = paymentMethodData?.paymentMethodSummary ?? [];

  // Computed stats from balance history
  const stats = useMemo(() => {
    if (balanceHistory.length === 0) return null;
    const incomes = balanceHistory.map(h => h.income);
    const expenses = balanceHistory.map(h => h.expense);
    const nets = balanceHistory.map(h => h.income - h.expense);
    const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
    const max = (arr: number[]) => Math.max(...arr);
    const bestMonthIdx = nets.indexOf(Math.max(...nets));
    const worstMonthIdx = nets.indexOf(Math.min(...nets));
    return {
      avgIncome: avg(incomes),
      avgExpense: avg(expenses),
      avgNet: avg(nets),
      maxIncome: max(incomes),
      maxExpense: max(expenses),
      bestMonth: balanceHistory[bestMonthIdx]?.month ?? "",
      worstMonth: balanceHistory[worstMonthIdx]?.month ?? "",
      bestNet: Math.max(...nets),
      worstNet: Math.min(...nets),
    };
  }, [balanceHistory]);

  // Running net balance (cumulative) from history
  const historyWithCumulative = useMemo(() => {
    let cum = 0;
    return balanceHistory.map(h => {
      cum += h.income - h.expense;
      return { ...h, cumulative: cum };
    });
  }, [balanceHistory]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-fg sm:text-2xl">Relatórios</h1>
          <p className="text-sm text-fg-muted">Análise financeira detalhada</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={prevMonth}
            aria-label="Mês anterior"
            className="tap-target rounded-lg border border-line p-2 text-fg-secondary hover:text-fg transition-colors"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="flex flex-1 items-center gap-2">
            <select
              value={month}
              aria-label="Mês"
              onChange={(e) => setMonth(Number(e.target.value))}
              className="flex-1 rounded-lg border border-line bg-canvas px-2 py-2 text-base text-fg focus:border-brand-soft sm:text-sm focus:outline-none sm:flex-none sm:px-3"
            >
              {MONTHS_LABEL.map((m, i) => (
                <option key={i} value={i + 1}>{m}</option>
              ))}
            </select>
            <select
              value={year}
              aria-label="Ano"
              onChange={(e) => setYear(Number(e.target.value))}
              className="rounded-lg border border-line bg-canvas px-2 py-2 text-base text-fg focus:border-brand-soft sm:text-sm focus:outline-none sm:px-3"
            >
              {[now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <button
            onClick={nextMonth}
            aria-label="Próximo mês"
            className="tap-target rounded-lg border border-line p-2 text-fg-secondary hover:text-fg transition-colors"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {hasError && (
        <div className="flex items-center gap-2 rounded-xl border border-negative/30 bg-negative-muted px-4 py-3 text-sm text-negative">
          <AlertCircle size={16} className="shrink-0" />
          Não foi possível carregar todos os dados dos relatórios. Alguns gráficos podem estar incompletos — tente recarregar a página.
        </div>
      )}

      {/* Summary stat cards */}
      {summaryLoading ? (
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {[...Array(4)].map((_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-card" />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard label="Saldo Total" value={summary?.totalBalance ?? 0} icon={<DollarSign size={16} />} color="brand" />
          <StatCard label={`Receitas — ${MONTHS_LABEL[month - 1]}`} value={summary?.monthIncome ?? 0} icon={<TrendingUp size={16} />} color="positive" />
          <StatCard label={`Despesas — ${MONTHS_LABEL[month - 1]}`} value={summary?.monthExpense ?? 0} icon={<TrendingDown size={16} />} color="negative" />
          <StatCard label="A Receber (total)" value={totalReceivable} icon={<CreditCard size={16} />} color="warning" />
        </div>
      )}

      {/* Period statistics */}
      {stats && (
        <Card>
          <div className="mb-3 flex items-center gap-2">
            <BarChart2 size={16} className="text-brand-soft" />
            <h3 className="text-sm font-semibold text-fg">Estatísticas dos últimos 6 meses</h3>
          </div>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <MiniStat label="Receita média/mês" value={stats.avgIncome} color="positive" />
            <MiniStat label="Despesa média/mês" value={stats.avgExpense} color="negative" />
            <MiniStat
              label={`Melhor mês (${formatMonthYear(stats.bestMonth)})`}
              value={stats.bestNet}
              color={stats.bestNet >= 0 ? "positive" : "negative"}
            />
            <MiniStat
              label={`Pior mês (${formatMonthYear(stats.worstMonth)})`}
              value={stats.worstNet}
              color={stats.worstNet >= 0 ? "positive" : "negative"}
            />
          </div>
        </Card>
      )}

      {/* Charts row 1 */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Balance history area chart */}
        <Card>
          <h3 className="mb-4 text-sm font-semibold text-fg">Receitas vs Despesas (6 meses)</h3>
          {summaryLoading ? (
            <ChartSkeleton />
          ) : balanceHistory.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={balanceHistory} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme().grid} vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ ...chartTheme().axisTick, fontSize: 11 }}
                  tickFormatter={formatMonthYear}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ ...chartTheme().axisTick, fontSize: 11 }}
                  tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => formatCurrency(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="income" name="Receitas" fill={tokenRgb("positive")} radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" name="Despesas" fill={tokenRgb("negative")} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        {/* Net balance area chart */}
        <Card>
          <h3 className="mb-4 text-sm font-semibold text-fg">Resultado líquido acumulado</h3>
          {summaryLoading ? (
            <ChartSkeleton />
          ) : balanceHistory.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={historyWithCumulative}>
                <defs>
                  <linearGradient id="gradNet" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={tokenRgb("chart-1")} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={tokenRgb("chart-1")} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme().grid} vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ ...chartTheme().axisTick, fontSize: 11 }}
                  tickFormatter={formatMonthYear}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ ...chartTheme().axisTick, fontSize: 11 }}
                  tickFormatter={(v) => `R$${(v / 1000).toFixed(1)}k`}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => formatCurrency(v)} />
                <Area
                  type="monotone"
                  dataKey="cumulative"
                  name="Resultado acumulado"
                  stroke={tokenRgb("chart-1")}
                  strokeWidth={2}
                  fill="url(#gradNet)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      {/* Charts row 2 — categories */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Expense by category */}
        <Card>
          <h3 className="mb-4 text-sm font-semibold text-fg">
            Despesas por categoria — {MONTHS_LABEL[month - 1]}/{year}
          </h3>
          {summaryLoading ? (
            <ChartSkeleton height={180} />
          ) : expenseByCategory.length === 0 ? (
            <EmptyChart message="Sem despesas com categoria neste mês." />
          ) : (
            <CategoryPieChart data={expenseByCategory} />
          )}
        </Card>

        {/* Income by category */}
        <Card>
          <h3 className="mb-4 text-sm font-semibold text-fg">
            Receitas por categoria — {MONTHS_LABEL[month - 1]}/{year}
          </h3>
          {summaryLoading ? (
            <ChartSkeleton height={180} />
          ) : incomeByCategory.length === 0 ? (
            <EmptyChart message="Sem receitas com categoria neste mês." />
          ) : (
            <CategoryPieChart data={incomeByCategory} />
          )}
        </Card>
      </div>

      {/* Payment method distribution */}
      <Card>
        <h3 className="mb-4 text-sm font-semibold text-fg">
          Despesas por meio de pagamento — {MONTHS_LABEL[month - 1]}/{year}
        </h3>
        {summaryLoading ? (
          <ChartSkeleton height={160} />
        ) : paymentMethods.length === 0 ? (
          <EmptyChart message="Sem despesas neste mês." />
        ) : (
          <div className="flex flex-col gap-6 sm:flex-row">
            <div className="flex justify-center sm:w-48">
              <ResponsiveContainer width={160} height={160}>
                <PieChart>
                  <Pie
                    data={paymentMethods}
                    dataKey="total"
                    nameKey="paymentMethod"
                    cx="50%"
                    cy="50%"
                    outerRadius={72}
                    innerRadius={44}
                  >
                    {paymentMethods.map((_, i) => (
                      <Cell key={i} fill={series[i % 6]} />
                    ))}
                  </Pie>
                  <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => formatCurrency(v)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 space-y-2">
              {paymentMethods.map((item, i) => (
                <div key={item.paymentMethod} className="flex items-center gap-3">
                  <div
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: series[i % 6] }}
                  />
                  <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                    <span className="text-sm text-fg-secondary truncate">
                      {PAYMENT_METHOD_LABELS[item.paymentMethod] ?? item.paymentMethod}
                    </span>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-fg-muted">{item.percentage.toFixed(1)}%</span>
                      <span className="text-sm font-medium text-fg">{formatCurrency(item.total)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Receivables + monthly breakdown */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Receivables by debtor */}
        <Card>
          <h3 className="mb-4 text-sm font-semibold text-fg">A receber por devedor</h3>
          {receivables.length === 0 ? (
            <EmptyChart message="Nenhum valor a receber pendente." />
          ) : (
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {receivables.map((r) => {
                const pct = r.totalAmount > 0 ? (r.receivedAmount / r.totalAmount) * 100 : 0;
                return (
                  <div key={r.debtorName}>
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-sm text-fg">{r.debtorName}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-fg-muted">{r.transactionCount} lançamento{r.transactionCount !== 1 ? "s" : ""}</span>
                        <span className="text-xs font-medium text-warning">
                          {formatCurrency(r.pendingAmount)} pendente
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full bg-line">
                        <div
                          className="h-2 rounded-full bg-warning transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs text-fg-muted w-12 text-right">{pct.toFixed(0)}%</span>
                    </div>
                    <div className="mt-1 flex justify-between text-xs text-fg-muted">
                      <span>Total: {formatCurrency(r.totalAmount)}</span>
                      <span>Recebido: {formatCurrency(r.receivedAmount)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Monthly summary table */}
        <Card>
          <h3 className="mb-4 text-sm font-semibold text-fg">Resumo mensal (6 meses)</h3>
          {summaryLoading ? (
            <ChartSkeleton />
          ) : balanceHistory.length === 0 ? (
            <EmptyChart />
          ) : (
            <>
              {/* Mobile: lista de cards — tabela de 4 colunas fica ilegível em telas estreitas */}
              <div className="space-y-2 sm:hidden">
                {[...balanceHistory].reverse().map((row) => {
                  const net = row.income - row.expense;
                  return (
                    <div key={row.month} className="rounded-lg border border-line p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium capitalize text-fg">{formatMonthYear(row.month)}</span>
                        <span className={`text-sm font-bold tabular-nums ${net >= 0 ? "text-brand-soft" : "text-negative"}`}>
                          {net >= 0 ? "+" : ""}{formatCurrency(net)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex justify-between text-xs tabular-nums">
                        <span className="text-positive">+ {formatCurrency(row.income)}</span>
                        <span className="text-negative">− {formatCurrency(row.expense)}</span>
                      </div>
                    </div>
                  );
                })}
                <div className="rounded-lg bg-canvas p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-fg-secondary">Total</span>
                    <span className={`text-sm font-bold tabular-nums ${
                      balanceHistory.reduce((s, h) => s + h.income - h.expense, 0) >= 0 ? "text-brand-soft" : "text-negative"
                    }`}>
                      {formatCurrency(balanceHistory.reduce((s, h) => s + h.income - h.expense, 0))}
                    </span>
                  </div>
                  <div className="mt-1.5 flex justify-between text-xs tabular-nums">
                    <span className="text-positive">+ {formatCurrency(balanceHistory.reduce((s, h) => s + h.income, 0))}</span>
                    <span className="text-negative">− {formatCurrency(balanceHistory.reduce((s, h) => s + h.expense, 0))}</span>
                  </div>
                </div>
              </div>

              {/* Desktop: tabela completa */}
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-line">
                      <th className="pb-2 text-left font-medium text-fg-muted">Mês</th>
                      <th className="pb-2 text-right font-medium text-fg-muted">Receitas</th>
                      <th className="pb-2 text-right font-medium text-fg-muted">Despesas</th>
                      <th className="pb-2 text-right font-medium text-fg-muted">Resultado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {[...balanceHistory].reverse().map((row) => {
                      const net = row.income - row.expense;
                      return (
                        <tr key={row.month} className="hover:bg-hover">
                          <td className="py-2 text-fg-secondary">{formatMonthYear(row.month)}</td>
                          <td className="py-2 text-right text-positive">{formatCurrency(row.income)}</td>
                          <td className="py-2 text-right text-negative">{formatCurrency(row.expense)}</td>
                          <td className={`py-2 text-right font-medium ${net >= 0 ? "text-brand-soft" : "text-negative"}`}>
                            {net >= 0 ? "+" : ""}{formatCurrency(net)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {balanceHistory.length > 0 && (
                    <tfoot>
                      <tr className="border-t border-line font-semibold">
                        <td className="pt-2 text-fg-secondary">Total</td>
                        <td className="pt-2 text-right text-positive">
                          {formatCurrency(balanceHistory.reduce((s, h) => s + h.income, 0))}
                        </td>
                        <td className="pt-2 text-right text-negative">
                          {formatCurrency(balanceHistory.reduce((s, h) => s + h.expense, 0))}
                        </td>
                        <td className={`pt-2 text-right ${
                          balanceHistory.reduce((s, h) => s + h.income - h.expense, 0) >= 0
                            ? "text-brand-soft" : "text-negative"
                        }`}>
                          {formatCurrency(balanceHistory.reduce((s, h) => s + h.income - h.expense, 0))}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Credit card invoices */}
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-fg">Histórico de faturas por cartão</h3>
          {cards.length > 0 && (
            <select
              value={selectedCardId}
              onChange={(e) => setSelectedCardId(e.target.value)}
              className="rounded-lg border border-line bg-canvas px-3 py-1.5 text-sm text-fg focus:border-brand-soft focus:outline-none"
            >
              <option value="">Selecione um cartão</option>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.brand})</option>
              ))}
            </select>
          )}
        </div>

        {cards.length === 0 ? (
          <EmptyChart message="Nenhum cartão de crédito cadastrado." />
        ) : !selectedCardId ? (
            <p className="py-8 text-center text-sm text-fg-muted">Selecione um cartão para ver o histórico de faturas.</p>
          ) : invoices.length === 0 ? (
            <p className="py-8 text-center text-sm text-fg-muted">Nenhuma fatura encontrada.</p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={[...invoices].reverse().slice(-12)} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme().grid} vertical={false} />
                  <XAxis
                    dataKey="referenceMonth"
                    tick={{ ...chartTheme().axisTick, fontSize: 11 }}
                    tickFormatter={formatMonthYear}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ ...chartTheme().axisTick, fontSize: 11 }}
                    tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => formatCurrency(v)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="totalAmount" name="Total fatura" fill={tokenRgb("chart-1")} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="paidAmount" name="Pago" fill={tokenRgb("positive")} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>

              {/* Mobile: lista de cards — tabela de 5 colunas fica ilegível em telas estreitas */}
              <div className="mt-4 space-y-2 sm:hidden">
                {[...invoices].reverse().slice(0, 12).map((inv) => (
                  <div key={inv.id} className="rounded-lg border border-line p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium capitalize text-fg">{formatMonthYear(inv.referenceMonth)}</span>
                      <InvoiceStatusBadge status={inv.status} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-fg-muted">
                      <span>Vence {inv.dueDate ? new Date(inv.dueDate + "T00:00:00").toLocaleDateString("pt-BR") : "—"}</span>
                      <span className="tabular-nums">
                        <span className="text-fg font-medium">{formatCurrency(inv.totalAmount)}</span>
                        {" · "}
                        <span className="text-positive">{formatCurrency(inv.paidAmount)} pago</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop: tabela completa */}
              <div className="mt-4 hidden overflow-x-auto sm:block">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-line">
                      <th className="pb-2 text-left font-medium text-fg-muted">Mês ref.</th>
                      <th className="pb-2 text-right font-medium text-fg-muted">Vencimento</th>
                      <th className="pb-2 text-right font-medium text-fg-muted">Total</th>
                      <th className="pb-2 text-right font-medium text-fg-muted">Pago</th>
                      <th className="pb-2 text-right font-medium text-fg-muted">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {[...invoices].reverse().slice(0, 12).map((inv) => (
                      <tr key={inv.id} className="hover:bg-hover">
                        <td className="py-2 text-fg-secondary">{formatMonthYear(inv.referenceMonth)}</td>
                        <td className="py-2 text-right text-fg-secondary">{inv.dueDate ? new Date(inv.dueDate + "T00:00:00").toLocaleDateString("pt-BR") : "—"}</td>
                        <td className="py-2 text-right text-fg font-medium">{formatCurrency(inv.totalAmount)}</td>
                        <td className="py-2 text-right text-positive">{formatCurrency(inv.paidAmount)}</td>
                        <td className="py-2 text-right">
                          <InvoiceStatusBadge status={inv.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
      </Card>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatCard({
  label, value, icon, color,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  color: "brand" | "positive" | "negative" | "warning";
}) {
  const colorMap = {
    brand: { bg: "bg-brand-muted", text: "text-brand-soft", val: "text-brand-soft" },
    positive: { bg: "bg-positive-muted", text: "text-positive", val: "text-positive" },
    negative: { bg: "bg-negative-muted", text: "text-negative", val: "text-negative" },
    warning: { bg: "bg-warning-muted", text: "text-warning", val: "text-warning" },
  };
  const c = colorMap[color];
  return (
    <Card>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-fg-muted">{label}</p>
          <p className={`mt-1 text-lg font-bold ${c.val}`}>{formatCurrency(value)}</p>
        </div>
        <div className={`rounded-lg p-2 ${c.bg} ${c.text}`}>{icon}</div>
      </div>
    </Card>
  );
}

function MiniStat({ label, value, color }: { label: string; value: number; color: "positive" | "negative" | "brand" }) {
  const cls = { positive: "text-positive", negative: "text-negative", brand: "text-brand-soft" }[color];
  return (
    <div className="rounded-lg border border-line p-3">
      <p className="text-xs text-fg-muted">{label}</p>
      <p className={`mt-1 text-sm font-semibold ${cls}`}>{formatCurrency(value)}</p>
    </div>
  );
}

function EmptyChart({ message = "Sem dados suficientes." }: { message?: string }) {
  return (
    <div className="flex h-48 items-center justify-center">
      <p className="text-sm text-fg-muted">{message}</p>
    </div>
  );
}

function ChartSkeleton({ height = 220 }: { height?: number }) {
  return <div className="animate-pulse rounded-lg bg-hover" style={{ height }} />;
}

function CategoryPieChart({ data }: { data: { categoryName: string; categoryColor: string; total: number; percentage: number }[] }) {
  return (
    <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
      <div className="shrink-0 xl:w-48">
        <ResponsiveContainer width="100%" height={180}>
          <PieChart>
            <Pie
              data={data}
              dataKey="total"
              nameKey="categoryName"
              cx="50%"
              cy="50%"
              outerRadius={80}
              innerRadius={48}
            >
              {data.map((entry, i) => (
                <Cell key={i} fill={entry.categoryColor} />
              ))}
            </Pie>
            <Tooltip
              {...TOOLTIP_STYLE}
              formatter={(v: number, _: string, props: { payload?: { categoryName?: string } }) => [
                formatCurrency(v),
                props.payload?.categoryName ?? "",
              ]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="flex-1 space-y-2">
        {data.map((item, i) => (
          <div key={i}>
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.categoryColor }} />
                <span className="text-xs text-fg-secondary truncate">{item.categoryName}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-fg-muted">{item.percentage.toFixed(1)}%</span>
                <span className="text-xs font-medium text-fg">{formatCurrency(item.total)}</span>
              </div>
            </div>
            <div className="h-1 rounded-full bg-line">
              <div
                className="h-1 rounded-full transition-all"
                style={{ width: `${item.percentage}%`, backgroundColor: item.categoryColor }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function InvoiceStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    open: { label: "Aberta", cls: "text-info bg-info-muted" },
    closed: { label: "Fechada", cls: "text-warning bg-warning-muted" },
    paid: { label: "Paga", cls: "text-positive bg-positive-muted" },
    partial: { label: "Parcial", cls: "text-brand-soft bg-brand-muted" },
  };
  const s = map[status] ?? { label: status, cls: "text-fg-secondary bg-raised" };
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>
  );
}
