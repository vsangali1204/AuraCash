import { useEffect, useMemo, useState } from "react";
import { useApolloClient, useQuery } from "@apollo/client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { Wallet, CreditCard as CardIcon, ChevronLeft, ChevronRight } from "lucide-react";

import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { ACCOUNTS_QUERY } from "@/graphql/queries/accounts";
import { CREDIT_CARDS_QUERY, ALL_INVOICES_QUERY } from "@/graphql/queries/creditCards";
import { DASHBOARD_SUMMARY_QUERY } from "@/graphql/queries/transactions";
import { cn, formatCurrency, formatDate, formatMonthYear, roundMoney, addMonths, todayISO } from "@/lib/utils";
import type { Account, CreditCard, DashboardSummary, InvoiceWithCard } from "@/types";
import { chartTheme, tokenRgb } from "@/lib/theme";

const TOOLTIP_STYLE = chartTheme().tooltip;

type Mode = "income" | "card";

function MonthProjection({ date, impact, summary, openingBalance, loading, error }: { date: string; impact: number; summary?: DashboardSummary; openingBalance?: number; loading: boolean; error: boolean }) {
  const simulatedIncome = roundMoney((summary?.futureIncomeAmount ?? 0) + (summary?.recurrenceIncomeAmount ?? 0) + (summary?.monthReceivable ?? 0) + Math.max(impact, 0));
  const simulatedOut = roundMoney((summary?.pendingInvoicesAmount ?? 0) + (summary?.futureExpensesAmount ?? 0) + (summary?.recurrenceExpensesAmount ?? 0) + (summary?.recurrenceCreditPendingAmount ?? 0) + Math.max(-impact, 0));
  const after = roundMoney((openingBalance ?? 0) + simulatedIncome - simulatedOut);

  return (
    <Card className="min-w-0">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-fg">Projeção do mês</p>
          <p className="mt-0.5 text-xs capitalize text-fg-muted">{formatMonthYear(date.slice(0, 7))}</p>
        </div>
        <span className={cn("rounded-lg px-2.5 py-1 text-xs font-semibold", impact === 0 ? "bg-raised text-fg-muted" : impact > 0 ? "bg-positive-muted text-positive" : "bg-negative-muted text-negative")}>
          {impact === 0 ? "Sem parcela" : <>{impact > 0 ? "+ " : "− "}{formatCurrency(Math.abs(impact))}</>}
        </span>
      </div>
      {loading && !summary ? (
        <div className="space-y-3"><div className="h-5 animate-pulse rounded bg-canvas" /><div className="h-28 animate-pulse rounded bg-canvas" /></div>
      ) : error || !summary ? (
        <div className="rounded-xl border border-negative/20 bg-negative-muted p-4 text-sm text-negative">
          Não foi possível carregar a projeção deste mês. Tente selecionar o mês novamente.
        </div>
      ) : (
        <div>
          <div className="flex items-center justify-between border-b border-line pb-3">
            <span className="text-sm text-fg-secondary">{openingBalance === summary?.totalBalance ? "Saldo atual em contas" : "Saldo trazido do mês anterior"}</span>
            <span className="text-sm font-semibold text-fg">{formatCurrency(openingBalance ?? 0)}</span>
          </div>
          <div className="flex flex-col gap-4 py-4 sm:flex-row sm:gap-0">
            <div className="flex-1 space-y-2">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-positive">O que ainda entra</p>
              <ProjectionRow color="bg-positive" label="Receitas agendadas" value={summary?.futureIncomeAmount ?? 0} positive />
              <ProjectionRow color="bg-brand-soft" label="Recorrências (salário etc.)" value={summary?.recurrenceIncomeAmount ?? 0} positive />
              <ProjectionRow color="bg-info" label="Cobranças a receber" value={summary?.monthReceivable ?? 0} positive />
              {impact > 0 && <ProjectionRow color="bg-brand-soft" label="Recebimento simulado" value={impact} positive highlight />}
              <div className="mt-1 flex items-center justify-between border-t border-line/60 pt-2"><span className="text-xs font-semibold text-fg-secondary">Total de entradas</span><span className="text-sm font-bold text-positive">+ {formatCurrency(simulatedIncome)}</span></div>
            </div>
            <div className="hidden w-px bg-line sm:mx-6 sm:block" /><div className="h-px bg-line sm:hidden" />
            <div className="flex-1 space-y-2">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-negative">O que ainda sai</p>
              <ProjectionRow color="bg-warning" label="Faturas de cartão" value={summary?.pendingInvoicesAmount ?? 0} />
              <ProjectionRow color="bg-negative" label="Boletos" value={roundMoney((summary?.futureExpensesAmount ?? 0) + (summary?.recurrenceExpensesAmount ?? 0))} />
              <ProjectionRow color="bg-brand-soft" label="Recorrências no crédito não lançadas" value={summary?.recurrenceCreditPendingAmount ?? 0} />
              {impact < 0 && <ProjectionRow color="bg-brand-soft" label="Parcela simulada" value={Math.abs(impact)} highlight />}
              <div className="mt-1 flex items-center justify-between border-t border-line/60 pt-2"><span className="text-xs font-semibold text-fg-secondary">Total de saídas</span><span className="text-sm font-bold text-negative">− {formatCurrency(simulatedOut)}</span></div>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-line pt-3">
            <div><span className="text-sm font-semibold text-fg">Saldo estimado fim do mês</span><p className="text-[11px] text-fg-muted">{impact === 0 ? "Neste mês não há parcela simulada" : "Já inclui a parcela simulada deste mês"}</p></div>
            <span className={cn("text-lg font-bold", after >= 0 ? "text-brand-soft" : "text-negative")}>{formatCurrency(after)}</span>
          </div>
        </div>
      )}
    </Card>
  );
}

function ProjectionRow({ color, label, value, positive = false, highlight = false }: { color: string; label: string; value: number; positive?: boolean; highlight?: boolean }) {
  return <div className={cn("flex items-center justify-between gap-3", highlight && "rounded-lg bg-brand-muted px-2 py-1")}><span className="flex items-center gap-2 text-xs text-fg-muted"><span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", color)} />{label}</span><span className={cn("whitespace-nowrap text-sm font-medium", positive ? "text-positive" : "text-negative")}>{positive ? "+ " : "− "}{formatCurrency(value)}</span></div>;
}

function ProjectionTimeline({ items }: { items: Array<{ key: string; date: string; impact: number }> }) {
  const [selected, setSelected] = useState(0);
  const [summaries, setSummaries] = useState<Record<string, DashboardSummary>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const client = useApolloClient();
  const itemsKey = items.map((projection) => `${projection.key}:${projection.impact}`).join("|");
  const safeIndex = Math.min(selected, Math.max(items.length - 1, 0));
  const item = items[safeIndex];

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    Promise.all(items.map(async (projection) => {
      const [year, month] = projection.date.slice(0, 7).split("-").map(Number);
      const result = await client.query<{ dashboardSummary: DashboardSummary }>({
        query: DASHBOARD_SUMMARY_QUERY, variables: { year, month }, fetchPolicy: "network-only",
      });
      return [projection.key, result.data.dashboardSummary] as const;
    })).then((entries) => {
      if (active) setSummaries(Object.fromEntries(entries));
    }).catch(() => {
      if (active) setError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [client, itemsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const openingBalances = useMemo(() => {
    const balances: number[] = [];
    let balance = summaries[items[0]?.key]?.totalBalance ?? 0;
    items.forEach((projection, index) => {
      balances[index] = balance;
      const summary = summaries[projection.key];
      if (!summary) return;
      const income = (summary.futureIncomeAmount ?? 0) + (summary.recurrenceIncomeAmount ?? 0) + (summary.monthReceivable ?? 0) + Math.max(projection.impact, 0);
      const out = (summary.pendingInvoicesAmount ?? 0) + (summary.futureExpensesAmount ?? 0) + (summary.recurrenceExpensesAmount ?? 0) + (summary.recurrenceCreditPendingAmount ?? 0) + Math.max(-projection.impact, 0);
      balance = roundMoney(balance + income - out);
    });
    return balances;
  }, [items, summaries]);

  if (!item) return null;
  return (
    <div className="space-y-3 lg:col-span-2">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div><h2 className="text-base font-semibold text-fg">Projeção dos próximos meses</h2><p className="mt-1 text-xs text-fg-muted">A mesma projeção do Dashboard, incluindo a parcela simulada em cada mês.</p></div>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Mês anterior" disabled={safeIndex === 0} onClick={() => setSelected((v) => Math.max(0, v - 1))} className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-fg-secondary hover:text-fg disabled:opacity-30"><ChevronLeft size={16} /></button>
          <span className="min-w-[130px] text-center text-sm font-semibold capitalize text-fg">{formatMonthYear(item.date.slice(0, 7))}</span>
          <button type="button" aria-label="Próximo mês" disabled={safeIndex === items.length - 1} onClick={() => setSelected((v) => Math.min(items.length - 1, v + 1))} className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-fg-secondary hover:text-fg disabled:opacity-30"><ChevronRight size={16} /></button>
        </div>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {items.map((month, index) => <button key={month.key} type="button" onClick={() => setSelected(index)} className={cn("shrink-0 rounded-lg border px-3 py-1.5 text-xs capitalize transition-colors", index === safeIndex ? "border-brand-soft/50 bg-brand-muted text-brand-soft" : "border-line text-fg-muted hover:text-fg-secondary")}>{formatMonthYear(month.date.slice(0, 7))}</button>)}
      </div>
      <MonthProjection key={item.key} date={item.date} impact={item.impact} summary={summaries[item.key]} openingBalance={openingBalances[safeIndex]} loading={loading} error={error} />
    </div>
  );
}

function buildProjectionMonths(items: Array<{ date: string; impact: number }>) {
  if (items.length === 0) return [];
  const firstMonth = items.map((item) => item.date.slice(0, 7)).sort()[0];
  const sortedMonths = items.map((item) => item.date.slice(0, 7)).sort();
  const lastMonth = sortedMonths[sortedMonths.length - 1] ?? firstMonth;
  const [firstYear, firstNumber] = firstMonth.split("-").map(Number);
  const [lastYear, lastNumber] = lastMonth.split("-").map(Number);
  const installmentSpan = (lastYear - firstYear) * 12 + lastNumber - firstNumber + 1;
  const monthCount = Math.max(12, installmentSpan);

  return Array.from({ length: monthCount }, (_, index) => {
    const date = addMonths(`${firstMonth}-01`, index);
    const month = date.slice(0, 7);
    const impact = roundMoney(items.filter((item) => item.date.startsWith(month)).reduce((total, item) => total + item.impact, 0));
    return { key: month, date, impact };
  });
}

/** Divide o total em N parcelas (base + resto na última) — mesma regra usada no backend ao criar parcelamentos. */
function splitInstallments(total: number, n: number): number[] {
  const base = roundMoney(total / n);
  const amounts = Array(n).fill(base);
  amounts[n - 1] = roundMoney(total - base * (n - 1));
  return amounts;
}

export function SimulatorPage() {
  const [mode, setMode] = useState<Mode>("income");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-fg sm:text-2xl">Simulador</h1>
        <p className="mt-1 text-sm text-fg-secondary">
          Veja o impacto de um recebimento ou de uma compra parcelada antes de decidir — nada aqui é salvo.
        </p>
      </div>

      <div className="inline-flex rounded-lg border border-line bg-card p-1">
        <button
          onClick={() => setMode("income")}
          className={cn(
            "flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors",
            mode === "income" ? "bg-brand text-brand-fg" : "text-fg-secondary hover:text-fg"
          )}
        >
          <Wallet size={15} /> Recebimento parcelado
        </button>
        <button
          onClick={() => setMode("card")}
          className={cn(
            "flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors",
            mode === "card" ? "bg-brand text-brand-fg" : "text-fg-secondary hover:text-fg"
          )}
        >
          <CardIcon size={15} /> Parcelamento no cartão
        </button>
      </div>

      {mode === "income" ? <IncomeSimulator /> : <CardSimulator />}
    </div>
  );
}

// ── Modo A: recebimento parcelado ─────────────────────────────────────────────

const incomeSchema = z.object({
  totalAmount: z.coerce.number().positive("Valor deve ser positivo"),
  installments: z.coerce.number().int().min(1).max(48),
  firstDate: z.string().min(1, "Data obrigatória"),
  accountId: z.string().min(1, "Conta obrigatória"),
});
type IncomeFormData = z.infer<typeof incomeSchema>;

function IncomeSimulator() {
  const { data: accountsData } = useQuery<{ accounts: Account[] }>(ACCOUNTS_QUERY);
  const accounts = accountsData?.accounts ?? [];

  const { register, watch, formState: { errors } } = useForm<IncomeFormData>({
    resolver: zodResolver(incomeSchema),
    defaultValues: { installments: 2, firstDate: todayISO(), accountId: "" },
  });

  const totalAmount = Number(watch("totalAmount")) || 0;
  const installments = Number(watch("installments")) || 1;
  const firstDate = watch("firstDate") || todayISO();
  const accountId = watch("accountId");

  const account = accounts.find((a) => a.id === accountId) ?? null;

  const schedule = useMemo(() => {
    if (!totalAmount || !installments) return [];
    return splitInstallments(totalAmount, installments).map((amount, i) => ({
      number: i + 1,
      date: addMonths(firstDate, i),
      amount,
    }));
  }, [totalAmount, installments, firstDate]);

  const chartData = useMemo(() => {
    if (!account || schedule.length === 0) return [];
    let cumulative = account.currentBalance;
    return schedule.map((s) => {
      cumulative = roundMoney(cumulative + s.amount);
      return { month: s.date.slice(0, 7), atual: account.currentBalance, simulado: cumulative };
    });
  }, [account, schedule]);

  const finalBalance = chartData.length > 0 ? chartData[chartData.length - 1].simulado : null;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card>
        <h2 className="mb-4 text-sm font-semibold text-fg">Dados do recebimento</h2>
        <form className="space-y-3">
          <Input
            label="Valor total (R$)"
            type="number"
            step="0.01" inputMode="decimal"
            error={errors.totalAmount?.message}
            {...register("totalAmount")}
          />
          <Input
            label="Número de parcelas"
            type="number"
            min={1}
            max={48}
            error={errors.installments?.message}
            {...register("installments")}
          />
          <Input
            label="Data da 1ª parcela"
            type="date"
            error={errors.firstDate?.message}
            {...register("firstDate")}
          />
          <Select
            label="Conta de destino"
            options={accounts.map((a) => ({ value: a.id, label: a.name }))}
            placeholder="Selecione a conta"
            error={errors.accountId?.message}
            {...register("accountId")}
          />
        </form>
      </Card>

      <div className="space-y-5">
        {!account || schedule.length === 0 ? (
          <Card className="flex h-full min-h-[220px] items-center justify-center">
            <p className="px-4 text-center text-sm text-fg-muted">
              Preencha o valor, as parcelas e a conta para ver a simulação.
            </p>
          </Card>
        ) : (
          <>
            <Card>
              <div className="mb-1 flex items-center justify-between">
                <p className="text-xs text-fg-muted">Saldo atual — {account.name}</p>
                <p className="text-sm font-semibold text-fg">{formatCurrency(account.currentBalance)}</p>
              </div>
              <div className="mb-4 flex items-center justify-between">
                <p className="text-xs text-fg-muted">Saldo após receber tudo</p>
                <p className="text-sm font-bold text-positive">{formatCurrency(finalBalance ?? 0)}</p>
              </div>
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme().grid} />
                  <XAxis dataKey="month" tick={{ ...chartTheme().axisTick, fontSize: 10 }} tickFormatter={(v) => formatMonthYear(v)} />
                  <YAxis tick={{ ...chartTheme().axisTick, fontSize: 10 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => formatCurrency(v)} labelFormatter={(v) => formatMonthYear(String(v))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="atual" name="Saldo atual" stroke={tokenRgb("fg-muted")} strokeDasharray="4 4" dot={false} />
                  <Line type="monotone" dataKey="simulado" name="Saldo simulado" stroke={tokenRgb("positive")} strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
              <p className="mt-2 text-[11px] text-fg-muted">
                Considera só este recebimento somado ao saldo atual de {account.name} — não inclui outras contas, recorrências ou faturas.
              </p>
            </Card>

            <Card padding="none" className="overflow-hidden">
              <div className="border-b border-line px-4 py-3">
                <p className="text-sm font-semibold text-fg">Parcelas</p>
              </div>
              <div className="divide-y divide-line/60">
                {schedule.map((s) => (
                  <div key={s.number} className="flex items-center justify-between px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-muted text-[11px] font-semibold text-brand-soft">
                        {s.number}
                      </span>
                      <span className="text-xs text-fg-secondary">{formatDate(s.date)}</span>
                    </div>
                    <span className="text-sm font-semibold text-fg tabular-nums">{formatCurrency(s.amount)}</span>
                  </div>
                ))}
              </div>
            </Card>
          </>
        )}
      </div>
      {account && schedule.length > 0 && (
        <ProjectionTimeline items={buildProjectionMonths(schedule.map((s) => ({ date: s.date, impact: s.amount })))} />
      )}
    </div>
  );
}

// ── Modo B: parcelamento no cartão ────────────────────────────────────────────

const cardSchema = z.object({
  creditCardId: z.string().min(1, "Cartão obrigatório"),
  totalAmount: z.coerce.number().positive("Valor deve ser positivo"),
  installments: z.coerce.number().int().min(1).max(48),
  purchaseDate: z.string().min(1, "Data obrigatória"),
});
type CardFormData = z.infer<typeof cardSchema>;

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** Mês (YYYY-MM) da 1ª fatura que recebe a compra — mesma regra de get_first_invoice_month no backend. */
function getFirstInvoiceMonthYM(purchaseDate: string, closingDay: number): string {
  const [y, m, d] = purchaseDate.split("-").map(Number);
  if (d < closingDay) return `${y}-${String(m).padStart(2, "0")}`;
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, "0")}`;
}

/** Data de vencimento da fatura de referência — mesma regra de get_or_create_invoice no backend. */
function getInvoiceDueDate(ym: string, closingDay: number, dueDay: number): string {
  const [y, m] = ym.split("-").map(Number);
  if (dueDay >= closingDay) {
    const maxDay = daysInMonth(y, m);
    return `${y}-${String(m).padStart(2, "0")}-${String(Math.min(dueDay, maxDay)).padStart(2, "0")}`;
  }
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const maxDay = daysInMonth(ny, nm);
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(dueDay, maxDay)).padStart(2, "0")}`;
}

function CardSimulator() {
  const { data: cardsData } = useQuery<{ creditCards: CreditCard[] }>(CREDIT_CARDS_QUERY);
  const { data: allInvData } = useQuery<{ allInvoices: InvoiceWithCard[] }>(ALL_INVOICES_QUERY);
  const cards = cardsData?.creditCards ?? [];
  const allInvoices = allInvData?.allInvoices ?? [];

  const { register, watch, formState: { errors } } = useForm<CardFormData>({
    resolver: zodResolver(cardSchema),
    defaultValues: { creditCardId: "", installments: 1, purchaseDate: todayISO() },
  });

  const creditCardId = watch("creditCardId");
  const totalAmount = Number(watch("totalAmount")) || 0;
  const installments = Number(watch("installments")) || 1;
  const purchaseDate = watch("purchaseDate") || todayISO();

  const card = cards.find((c) => c.id === creditCardId) ?? null;

  const schedule = useMemo(() => {
    if (!card || !totalAmount || !installments) return [];
    const firstYm = getFirstInvoiceMonthYM(purchaseDate, card.closingDay);
    return splitInstallments(totalAmount, installments).map((amount, i) => {
      const ym = addMonths(`${firstYm}-01`, i).slice(0, 7);
      return { number: i + 1, ym, dueDate: getInvoiceDueDate(ym, card.closingDay, card.dueDay), amount };
    });
  }, [card, totalAmount, installments, purchaseDate]);

  const chartData = useMemo(() => {
    if (!card || schedule.length === 0) return [];
    return schedule.map((s) => {
      const existing = allInvoices.find(
        (inv) => inv.creditCardId === card.id && inv.referenceMonth.startsWith(s.ym)
      );
      const baseline = existing?.totalAmount ?? 0;
      return { month: s.ym, atual: baseline, simulada: roundMoney(baseline + s.amount) };
    });
  }, [card, schedule, allInvoices]);

  const availableAfter = card ? roundMoney(card.availableLimit - totalAmount) : null;
  const usedPctBefore = card && card.totalLimit > 0
    ? Math.min(100, ((card.totalLimit - card.availableLimit) / card.totalLimit) * 100)
    : 0;
  const usedPctAfter = card && card.totalLimit > 0 && availableAfter !== null
    ? Math.min(100, ((card.totalLimit - availableAfter) / card.totalLimit) * 100)
    : 0;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card>
        <h2 className="mb-4 text-sm font-semibold text-fg">Dados da compra</h2>
        <form className="space-y-3">
          <Select
            label="Cartão"
            options={cards.map((c) => ({ value: c.id, label: c.name }))}
            placeholder="Selecione o cartão"
            error={errors.creditCardId?.message}
            {...register("creditCardId")}
          />
          <Input
            label="Valor da compra (R$)"
            type="number"
            step="0.01" inputMode="decimal"
            error={errors.totalAmount?.message}
            {...register("totalAmount")}
          />
          <Input
            label="Número de parcelas"
            type="number"
            min={1}
            max={48}
            error={errors.installments?.message}
            {...register("installments")}
          />
          <Input
            label="Data da compra"
            type="date"
            error={errors.purchaseDate?.message}
            {...register("purchaseDate")}
          />
        </form>
      </Card>

      <div className="space-y-5">
        {!card || schedule.length === 0 ? (
          <Card className="flex h-full min-h-[220px] items-center justify-center">
            <p className="px-4 text-center text-sm text-fg-muted">
              Selecione o cartão, o valor e as parcelas para ver a simulação.
            </p>
          </Card>
        ) : (
          <>
            <Card>
              <p className="mb-3 text-sm font-semibold text-fg">Impacto no limite</p>
              <p className="mb-3 text-xs text-fg-muted">
                O limite disponível cai pelo valor total da compra assim que ela é registrada — mesmo parcelada, todas
                as parcelas já ficam reservadas nas faturas futuras.
              </p>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="text-fg-muted">Disponível hoje</span>
                <span className="font-semibold text-positive">{formatCurrency(card.availableLimit)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-line">
                <div className="h-1.5 rounded-full bg-brand" style={{ width: `${usedPctBefore}%` }} />
              </div>
              <div className="mb-2 mt-3 flex items-center justify-between text-xs">
                <span className="text-fg-muted">Disponível após a compra</span>
                <span className={cn("font-semibold", (availableAfter ?? 0) < 0 ? "text-negative" : "text-warning")}>
                  {formatCurrency(availableAfter ?? 0)}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-line">
                <div
                  className={cn("h-1.5 rounded-full", usedPctAfter > 90 ? "bg-negative" : "bg-warning")}
                  style={{ width: `${usedPctAfter}%` }}
                />
              </div>
            </Card>

            <Card>
              <p className="mb-4 text-sm font-semibold text-fg">Faturas afetadas</p>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme().grid} />
                  <XAxis dataKey="month" tick={{ ...chartTheme().axisTick, fontSize: 10 }} tickFormatter={(v) => formatMonthYear(v)} />
                  <YAxis tick={{ ...chartTheme().axisTick, fontSize: 10 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip {...TOOLTIP_STYLE} formatter={(v: number) => formatCurrency(v)} labelFormatter={(v) => formatMonthYear(String(v))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="atual" name="Fatura atual" fill={tokenRgb("fg-muted")} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="simulada" name="Fatura + parcela simulada" fill={tokenRgb("warning")} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>

            <Card padding="none" className="overflow-hidden">
              <div className="border-b border-line px-4 py-3">
                <p className="text-sm font-semibold text-fg">Parcelas</p>
              </div>
              <div className="divide-y divide-line/60">
                {schedule.map((s) => (
                  <div key={s.number} className="flex items-center justify-between px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-warning-muted text-[11px] font-semibold text-warning">
                        {s.number}
                      </span>
                      <div>
                        <p className="text-xs capitalize text-fg-secondary">{formatMonthYear(s.ym)}</p>
                        <p className="text-[11px] text-fg-muted">vence {formatDate(s.dueDate)}</p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-fg tabular-nums">{formatCurrency(s.amount)}</span>
                  </div>
                ))}
              </div>
            </Card>
          </>
        )}
      </div>
      {card && schedule.length > 0 && (
        <ProjectionTimeline items={buildProjectionMonths(schedule.map((s) => ({ date: s.dueDate, impact: -s.amount })))} />
      )}
    </div>
  );
}
