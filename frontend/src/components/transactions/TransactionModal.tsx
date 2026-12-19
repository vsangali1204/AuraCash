import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useApolloClient, useMutation, useQuery } from "@apollo/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { ChevronDown } from "lucide-react";
import { z } from "zod";

import { InvoiceMonthSelect, chosenFirstInvoiceMonth } from "@/components/InvoiceMonthSelect";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { ACCOUNTS_QUERY } from "@/graphql/queries/accounts";
import { CATEGORIES_QUERY } from "@/graphql/queries/categories";
import { CREDIT_CARDS_QUERY } from "@/graphql/queries/creditCards";
import {
  CREATE_TRANSACTION_MUTATION, TRANSACTIONS_QUERY, UPDATE_TRANSACTION_MUTATION,
} from "@/graphql/queries/transactions";
import {
  buildSuggestions, exactSuggestion, guessCategory, loadLastUsed, matchSuggestions, saveLastUsed,
  type Suggestion, type TxType,
} from "@/lib/transactionAutofill";
import {
  addMonths, cn, firstInvoiceMonth, formatCurrency, formatMonthYear, roundMoney, todayISO,
} from "@/lib/utils";
import type { Account, Category, CreditCard, Transaction } from "@/types";

// ── Schema ─────────────────────────────────────────────────────────────────

const schema = z
  .object({
    description: z.string().trim().min(1, "Descrição obrigatória"),
    amount: z.coerce.number({ invalid_type_error: "Informe o valor" }).positive("Valor deve ser positivo"),
    transactionType: z.enum(["expense", "income", "transfer"]),
    paymentMethod: z.string(),
    date: z.string().min(1, "Data obrigatória"),
    accountId: z.string().optional(),
    transferAccountId: z.string().optional(),
    creditCardId: z.string().optional(),
    totalInstallments: z.coerce.number().int().min(1, "Mínimo 1").max(48, "Máximo 48").optional(),
    invoiceOffset: z.coerce.number().int().min(0).optional(),
    categoryId: z.string().optional(),
    notes: z.string().optional(),
    isReceivable: z.boolean().default(false),
    debtorName: z.string().optional(),
    competenceDate: z.string().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.transactionType === "transfer") {
      if (!d.accountId) ctx.addIssue({ code: "custom", path: ["accountId"], message: "Escolha a conta de origem" });
      if (!d.transferAccountId) ctx.addIssue({ code: "custom", path: ["transferAccountId"], message: "Escolha a conta de destino" });
      else if (d.transferAccountId === d.accountId) ctx.addIssue({ code: "custom", path: ["transferAccountId"], message: "Origem e destino iguais" });
    } else if (d.paymentMethod === "credit" && !d.creditCardId) {
      ctx.addIssue({ code: "custom", path: ["creditCardId"], message: "Escolha o cartão" });
    }
  });

type FormData = z.infer<typeof schema>;

const TYPES: { value: TxType; label: string; active: string }[] = [
  { value: "expense", label: "Despesa", active: "bg-negative-muted text-negative" },
  { value: "income", label: "Receita", active: "bg-positive-muted text-positive" },
  { value: "transfer", label: "Transferência", active: "bg-info-muted text-info" },
];

const PAYMENT_METHODS = [
  { value: "pix", label: "PIX" },
  { value: "debit", label: "Débito" },
  { value: "cash", label: "Dinheiro" },
  { value: "credit", label: "Crédito" },
];

function yesterdayISO() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const chip = (active: boolean) =>
  cn(
    "min-h-10 rounded-xl border px-3.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft disabled:cursor-not-allowed disabled:opacity-40",
    active ? "border-brand-soft bg-brand-muted text-brand-soft" : "border-line text-fg-secondary hover:bg-hover hover:text-fg",
  );

// ── Modal ──────────────────────────────────────────────────────────────────

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  /** Lançamento a editar; sem ele, o modal cria um novo. */
  transaction?: Transaction | null;
}

/** Modal de criar/editar lançamento, usado pelo botão "+" de todas as telas e pela
 *  página de lançamentos. O formulário só existe enquanto o modal está aberto: cada
 *  abertura começa do zero, sem herdar o que foi digitado no lançamento anterior. */
export function TransactionModal({ open, onClose, transaction }: TransactionModalProps) {
  const [dirty, setDirty] = useState(false);
  // "Salvar e novo" remonta o formulário mantendo tipo e data do lançamento salvo.
  const [seed, setSeed] = useState<{ key: number; type?: TxType; date?: string }>({ key: 0 });

  // Ao fechar, descarta o "Salvar e novo" pendente; a próxima abertura começa limpa.
  useEffect(() => {
    if (!open) { setDirty(false); setSeed((s) => ({ key: s.key + 1 })); }
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={transaction ? "Editar lançamento" : "Novo lançamento"}
      size="lg"
      closeOnBackdropClick={!dirty}
    >
      {open && (
        <TransactionForm
          key={`${transaction?.id ?? "novo"}-${seed.key}`}
          transaction={transaction ?? null}
          initialType={seed.type}
          initialDate={seed.date}
          onDirtyChange={setDirty}
          onClose={onClose}
          onSavedAndNew={(type, date) => { setDirty(false); setSeed((s) => ({ key: s.key + 1, type, date })); }}
        />
      )}
    </Modal>
  );
}

// ── Formulário ─────────────────────────────────────────────────────────────

interface FormProps {
  transaction: Transaction | null;
  initialType?: TxType;
  initialDate?: string;
  onDirtyChange: (dirty: boolean) => void;
  onClose: () => void;
  onSavedAndNew: (type: TxType, date: string) => void;
}

function TransactionForm({ transaction, initialType, initialDate, onDirtyChange, onClose, onSavedAndNew }: FormProps) {
  const editing = transaction;
  const { data: accountsData } = useQuery<{ accounts: Account[] }>(ACCOUNTS_QUERY);
  const { data: categoriesData } = useQuery<{ categories: Category[] }>(CATEGORIES_QUERY);
  const { data: cardsData } = useQuery<{ creditCards: CreditCard[] }>(CREDIT_CARDS_QUERY);
  // Histórico recente: alimenta as sugestões e o preenchimento automático.
  const { data: historyData } = useQuery<{ transactions: Transaction[] }>(TRANSACTIONS_QUERY, {
    variables: { limit: 300, offset: 0 },
    skip: !!editing,
    fetchPolicy: "cache-and-network",
  });

  const allAccounts = accountsData?.accounts ?? [];
  const allCards = cardsData?.creditCards ?? [];
  const categories = categoriesData?.categories ?? [];
  const suggestions = useMemo(() => buildSuggestions(historyData?.transactions ?? []), [historyData]);

  const startType: TxType = (editing?.transactionType as TxType) ?? initialType ?? "expense";
  const last = loadLastUsed(startType);

  const {
    register, handleSubmit, watch, setValue, getValues, setError, formState: { errors, isDirty },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: editing
      ? {
          description: editing.description,
          amount: editing.amount,
          transactionType: startType,
          paymentMethod: editing.paymentMethod,
          date: editing.date,
          accountId: editing.account?.id ?? "",
          creditCardId: editing.creditCard?.id ?? "",
          transferAccountId: editing.transferAccount?.id ?? "",
          categoryId: editing.category?.id ?? "",
          isReceivable: editing.isReceivable,
          debtorName: editing.debtorName ?? "",
          competenceDate: editing.competenceDate ?? "",
          notes: editing.notes ?? "",
          totalInstallments: editing.totalInstallments ?? 1,
          invoiceOffset: 0,
        }
      : {
          description: "",
          transactionType: startType,
          paymentMethod: startType === "transfer" ? "transfer" : last.paymentMethod ?? "pix",
          date: initialDate ?? todayISO(),
          accountId: last.accountId ?? "",
          creditCardId: last.creditCardId ?? "",
          transferAccountId: last.transferAccountId ?? "",
          categoryId: "",
          totalInstallments: 1,
          invoiceOffset: 0,
          isReceivable: false,
          debtorName: "",
          competenceDate: "",
          notes: "",
        },
  });

  useEffect(() => { onDirtyChange(isDirty); }, [isDirty, onDirtyChange]);

  const type = watch("transactionType");
  const payment = watch("paymentMethod");
  const description = watch("description");
  const creditCardId = watch("creditCardId");
  const date = watch("date");
  const amount = Number(watch("amount")) || 0;
  const installments = Number(watch("totalInstallments")) || 1;
  const isReceivable = watch("isReceivable");
  const isTransfer = type === "transfer";
  const isCredit = !isTransfer && payment === "credit";

  // Só lista contas/cartões ativos (mais o que já está no lançamento em edição).
  const accounts = allAccounts.filter((a) => a.isActive !== false || a.id === editing?.account?.id || a.id === editing?.transferAccount?.id);
  const cards = allCards.filter((c) => c.isActive !== false || c.id === editing?.creditCard?.id);
  const selectedCard = cards.find((c) => c.id === creditCardId);

  // Campos que a pessoa escolheu à mão: o preenchimento automático não mexe neles.
  const manual = useRef(new Set<string>());
  const autoCategory = useRef<string | null>(null);
  const set = (name: keyof FormData, value: unknown) => setValue(name, value as never, { shouldDirty: true, shouldValidate: false });

  // Conta/cartão padrão: o último usado (se ainda existir) ou o primeiro. As listas
  // chegam depois do formulário montar, por isso o efeito.
  useEffect(() => {
    if (editing || !accounts.length) return;
    const cur = getValues("accountId");
    if (!cur || !accounts.some((a) => a.id === cur)) setValue("accountId", accounts[0].id);
    const dest = getValues("transferAccountId");
    const origin = getValues("accountId");
    if (!dest || dest === origin || !accounts.some((a) => a.id === dest)) {
      setValue("transferAccountId", accounts.find((a) => a.id !== origin)?.id ?? "");
    }
  }, [accounts.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (editing || !cards.length) return;
    const cur = getValues("creditCardId");
    if (!cur || !cards.some((c) => c.id === cur)) setValue("creditCardId", cards[0].id);
  }, [cards.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sem cartão cadastrado, "Crédito" lembrado do último lançamento vira PIX.
  useEffect(() => {
    if (!editing && cardsData && !cards.length && getValues("paymentMethod") === "credit") setValue("paymentMethod", "pix");
  }, [cardsData]); // eslint-disable-line react-hooks/exhaustive-deps

  const categoryFits = (id: string | undefined, t: TxType) => {
    const c = categories.find((x) => x.id === id);
    return !c || t === "transfer" || c.categoryType === "both" || c.categoryType === t;
  };

  function applySuggestion(s: Suggestion, fromClick: boolean) {
    if (fromClick) {
      set("description", s.description);
      if (!getValues("amount")) set("amount", s.amount);
    }
    if (s.categoryId && (fromClick || !manual.current.has("categoryId"))) {
      set("categoryId", s.categoryId);
      autoCategory.current = s.categoryId;
    }
    if (!manual.current.has("payment") || fromClick) {
      if (s.transactionType !== "transfer") set("paymentMethod", s.paymentMethod);
      if (s.paymentMethod === "credit" && s.creditCardId && cards.some((c) => c.id === s.creditCardId)) set("creditCardId", s.creditCardId);
      if (s.accountId && accounts.some((a) => a.id === s.accountId)) set("accountId", s.accountId);
      if (s.transferAccountId && accounts.some((a) => a.id === s.transferAccountId)) set("transferAccountId", s.transferAccountId);
    }
  }

  // Preenchimento automático enquanto digita: descrição idêntica a um lançamento
  // anterior copia categoria e forma de pagamento; senão tenta adivinhar a categoria.
  useEffect(() => {
    if (editing) return;
    const exact = exactSuggestion(suggestions, description ?? "", type);
    if (exact) { applySuggestion(exact, false); return; }
    if (manual.current.has("categoryId")) return;
    const guess = guessCategory(suggestions, description ?? "", type);
    const current = getValues("categoryId");
    if (guess && (!current || current === autoCategory.current)) {
      set("categoryId", guess);
      autoCategory.current = guess;
    }
  }, [description, suggestions, type]); // eslint-disable-line react-hooks/exhaustive-deps

  function setType(t: TxType) {
    if (t === type) return;
    set("transactionType", t);
    const lastForType = loadLastUsed(t);
    if (t === "transfer") {
      set("paymentMethod", "transfer");
      const origin = getValues("accountId");
      if (!getValues("transferAccountId") || getValues("transferAccountId") === origin) {
        set("transferAccountId", accounts.find((a) => a.id !== origin)?.id ?? "");
      }
    } else if (payment === "transfer" || !manual.current.has("payment")) {
      const pm = lastForType.paymentMethod ?? "pix";
      set("paymentMethod", pm === "credit" && !cards.length ? "pix" : pm);
    }
    if (!categoryFits(getValues("categoryId"), t)) set("categoryId", "");
  }

  function setPayment(pm: string) {
    manual.current.add("payment");
    set("paymentMethod", pm);
  }

  // ── Sugestões de descrição (combobox) ──
  const [showList, setShowList] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const matches = editing ? [] : matchSuggestions(suggestions, description ?? "", type);
  const listOpen = showList && matches.length > 0;

  function onDescriptionKey(e: KeyboardEvent<HTMLInputElement>) {
    if (!listOpen) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHighlight((h) => (h + 1) % matches.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHighlight((h) => (h <= 0 ? matches.length - 1 : h - 1)); }
    else if (e.key === "Enter" && highlight >= 0) { e.preventDefault(); pick(matches[highlight]); }
    else if (e.key === "Escape") { e.stopPropagation(); setShowList(false); }
  }

  const amountRef = useRef<HTMLInputElement | null>(null);
  function pick(s: Suggestion) {
    applySuggestion(s, true);
    setShowList(false);
    setHighlight(-1);
    requestAnimationFrame(() => { amountRef.current?.focus(); amountRef.current?.select(); });
  }

  // ── Envio ──
  const [create, { loading: creating }] = useMutation(CREATE_TRANSACTION_MUTATION, {
    // "active" atualiza qualquer tela aberta (dashboard, faturas, recorrências...).
    refetchQueries: "active",
    onError: (e) => toast.error(e.message),
  });
  const [update, { loading: updating }] = useMutation(UPDATE_TRANSACTION_MUTATION, {
    refetchQueries: "active",
    onCompleted: () => { toast.success("Lançamento atualizado!"); onClose(); },
    onError: (e) => toast.error(e.message),
  });

  const client = useApolloClient();

  /** Conta do lançamento; se nenhuma foi escolhida (a lista ainda não tinha
   *  carregado quando a pessoa enviou), usa a primeira conta ativa. */
  async function resolveAccount(id?: string) {
    if (id) return id;
    if (editing) return undefined;
    const list = accounts.length
      ? accounts
      : ((await client.query<{ accounts: Account[] }>({ query: ACCOUNTS_QUERY }).catch(() => null))?.data.accounts ?? [])
          .filter((a) => a.isActive !== false);
    return list[0]?.id;
  }

  async function submit(d: FormData, andNew: boolean) {
    if (creating || updating) return;
    const needsAccount = d.transactionType !== "transfer" && d.paymentMethod !== "credit";
    if (needsAccount) {
      const acc = await resolveAccount(d.accountId);
      if (!acc) {
        setError("accountId", { message: allAccounts.length || editing ? "Escolha a conta" : "Cadastre uma conta primeiro" });
        return;
      }
      d = { ...d, accountId: acc };
      setValue("accountId", acc);
    }
    const shared = {
      description: d.description.trim(),
      amount: roundMoney(d.amount),
      transactionType: d.transactionType,
      paymentMethod: d.transactionType === "transfer" ? "transfer" : d.paymentMethod,
      date: d.date,
      competenceDate: d.isReceivable ? d.competenceDate || null : null,
      categoryId: d.categoryId || null,
      notes: d.notes?.trim() || null,
      isReceivable: d.transactionType !== "transfer" && d.isReceivable,
      debtorName: d.isReceivable ? d.debtorName?.trim() || null : null,
    };

    if (editing) {
      const accId = shared.paymentMethod === "credit" ? null : d.accountId || null;
      update({ variables: { input: { id: editing.id, ...shared, accountId: accId } } });
      return;
    }

    const input: Record<string, unknown> = { ...shared };
    if (shared.paymentMethod === "credit") {
      input.creditCardId = d.creditCardId || null;
      input.accountId = null;
      input.totalInstallments = d.transactionType === "income" ? 1 : d.totalInstallments ?? 1;
      input.firstInvoiceMonth = chosenFirstInvoiceMonth(selectedCard, d.date, d.invoiceOffset ?? 0);
    } else if (d.transactionType === "transfer") {
      input.accountId = d.accountId || null;
      input.transferAccountId = d.transferAccountId || null;
    } else {
      input.accountId = d.accountId || null;
    }

    // Com onError definido o Apollo resolve a promessa mesmo quando o servidor
    // recusa; só é sucesso se o lançamento voltou.
    const result = await create({ variables: { input } }).catch(() => null);
    if (!result?.data?.createTransaction) return;
    saveLastUsed(d.transactionType, {
      paymentMethod: shared.paymentMethod,
      accountId: d.accountId,
      creditCardId: d.creditCardId,
      transferAccountId: d.transferAccountId,
    });
    toast.success("Lançamento criado!");
    if (andNew) onSavedAndNew(d.transactionType, d.date);
    else onClose();
  }

  // ── Opções ──
  const accountOptions = accounts.map((a) => ({ value: a.id, label: a.name }));
  const cardOptions = cards.map((c) => ({ value: c.id, label: c.name }));
  const categoryOptions = [
    { value: "", label: "Sem categoria" },
    ...categories.filter((c) => categoryFits(c.id, type)).map((c) => ({ value: c.id, label: c.name })),
  ];
  const paymentOptions = PAYMENT_METHODS.filter((p) => {
    if (p.value !== "credit") return true;
    if (editing) return editing.paymentMethod === "credit";
    return cards.length > 0;
  });

  const invoiceOffset = Number(watch("invoiceOffset")) || 0;
  const invoiceMonth = selectedCard && date ? addMonths(firstInvoiceMonth(date, selectedCard.closingDay), invoiceOffset) : null;
  const installmentValue = installments > 1 && amount > 0 ? roundMoney(amount / installments) : null;

  const hasAdvancedData = !!(editing?.notes || editing?.isReceivable);
  const [advanced, setAdvanced] = useState(hasAdvancedData);

  const today = todayISO();
  const yesterday = yesterdayISO();

  const descReg = register("description");
  const amountReg = register("amount");
  const trackManual = (name: string, reg: ReturnType<typeof register>) => ({
    ...reg,
    onChange: (e: { target: unknown }) => { manual.current.add(name); return reg.onChange(e); },
  });

  return (
    <form onSubmit={handleSubmit((d) => submit(d, false))} className="space-y-4" noValidate>
      {editing && editing.totalInstallments && editing.totalInstallments > 1 && (
        <div className="rounded-lg border border-warning/30 bg-warning-muted px-3 py-2 text-xs text-warning">
          Parcelado ({editing.installmentNumber}/{editing.totalInstallments}x). Valor e data são exclusivos desta parcela — descrição, categoria, notas e status de recebimento serão aplicados a todas.
        </div>
      )}

      {/* Tipo */}
      <div className="flex overflow-hidden rounded-xl border border-line" role="group" aria-label="Tipo de lançamento">
        {TYPES.map(({ value, label, active }, i) => {
          const disabled = !!editing && (value === "transfer") !== (editing.transactionType === "transfer");
          return (
            <button
              key={value}
              type="button"
              disabled={disabled}
              aria-pressed={type === value}
              onClick={() => setType(value)}
              className={cn(
                "flex-1 py-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-soft disabled:cursor-not-allowed disabled:opacity-30",
                i > 0 && "border-l border-line",
                type === value ? active : "text-fg-muted hover:bg-hover hover:text-fg-secondary",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Descrição com sugestões do histórico */}
      <div className="relative">
        <Input
          autoFocus
          label="Descrição"
          placeholder={isTransfer ? "Ex: Reserva, investimento..." : type === "income" ? "Ex: Salário, freela..." : "Ex: Mercado, Uber, conta de luz..."}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={listOpen}
          aria-controls={listOpen ? "sugestoes-descricao" : undefined}
          aria-activedescendant={listOpen && highlight >= 0 ? `sugestao-${highlight}` : undefined}
          error={errors.description?.message}
          {...descReg}
          onChange={(e) => { setShowList(true); setHighlight(-1); return descReg.onChange(e); }}
          onBlur={(e) => { setTimeout(() => setShowList(false), 150); return descReg.onBlur(e); }}
          onFocus={() => setShowList(true)}
          onKeyDown={onDescriptionKey}
        />
        {listOpen && (
          <ul
            id="sugestoes-descricao"
            role="listbox"
            className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-line bg-card shadow-pop"
          >
            {matches.map((s, i) => {
              const cat = categories.find((c) => c.id === s.categoryId);
              return (
                <li
                  key={s.description}
                  id={`sugestao-${i}`}
                  role="option"
                  aria-selected={i === highlight}
                  onMouseDown={(e) => { e.preventDefault(); pick(s); }}
                  className={cn("flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-sm", i === highlight ? "bg-hover text-fg" : "text-fg-secondary hover:bg-hover")}
                >
                  <span className="truncate">{s.description}{cat && <span className="ml-2 text-xs text-fg-muted">{cat.name}</span>}</span>
                  <span className="shrink-0 tabular-nums text-fg-muted">{formatCurrency(s.amount)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Valor e data */}
      <div className="grid grid-cols-1 gap-3 xs:grid-cols-2">
        <Input
          label="Valor (R$)"
          type="number"
          step="0.01"
          min="0"
          placeholder="0,00"
          error={errors.amount?.message}
          {...amountReg}
          ref={(el) => { amountReg.ref(el); amountRef.current = el; }}
        />
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="lancamento-data" className="text-sm font-medium text-fg-secondary">Data</label>
            <div className="flex gap-1">
              {[{ v: today, l: "Hoje" }, { v: yesterday, l: "Ontem" }].map(({ v, l }) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => set("date", v)}
                  className={cn("rounded-md px-2 py-0.5 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft", date === v ? "bg-brand-muted text-brand-soft" : "text-fg-muted hover:bg-hover hover:text-fg-secondary")}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <Input id="lancamento-data" type="date" error={errors.date?.message} {...register("date")} />
        </div>
      </div>

      {/* Como pagou / de onde veio */}
      {isTransfer ? (
        <div className="grid grid-cols-1 gap-3 xs:grid-cols-2">
          <Select label="De" options={accountOptions} placeholder="Conta de origem" error={errors.accountId?.message} disabled={!!editing} {...register("accountId")} />
          <Select label="Para" options={accountOptions} placeholder="Conta de destino" error={errors.transferAccountId?.message} disabled={!!editing} {...register("transferAccountId")} />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-col gap-1.5">
            <span id="lancamento-pagamento" className="text-sm font-medium text-fg-secondary">
              {type === "income" ? "Recebido via" : "Pago com"}
            </span>
            <div role="radiogroup" aria-labelledby="lancamento-pagamento" className="flex flex-wrap gap-2">
              {paymentOptions.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  role="radio"
                  aria-checked={payment === p.value}
                  onClick={() => setPayment(p.value)}
                  className={chip(payment === p.value)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {isCredit ? (
            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-3 xs:grid-cols-2">
                <Select label="Cartão" options={cardOptions} placeholder="Selecione" error={errors.creditCardId?.message} disabled={!!editing} {...trackManual("payment", register("creditCardId"))} />
                {!editing && type === "expense" && (
                  <Input label="Parcelas" type="number" min={1} max={48} error={errors.totalInstallments?.message} {...register("totalInstallments")} />
                )}
              </div>
              {!editing && invoiceMonth && (
                <p className="text-xs text-fg-muted">
                  {installmentValue ? `${installments}x de ${formatCurrency(installmentValue)} · 1ª parcela` : "Entra"} na fatura de{" "}
                  <span className="font-medium text-fg-secondary">{formatMonthYear(invoiceMonth)}</span>
                  {invoiceOffset === 0 && " (pela data da compra)"}
                </p>
              )}
            </div>
          ) : (
            <Select label={type === "income" ? "Conta que recebeu" : "Conta"} options={accountOptions} placeholder="Selecione" error={errors.accountId?.message} {...trackManual("payment", register("accountId"))} />
          )}
        </div>
      )}

      <Select label="Categoria" options={categoryOptions} {...trackManual("categoryId", register("categoryId"))} />

      {/* Mais opções */}
      <div className="rounded-xl border border-line">
        <button
          type="button"
          aria-expanded={advanced}
          onClick={() => setAdvanced((v) => !v)}
          className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-fg-secondary hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft"
        >
          Mais opções
          <ChevronDown size={16} className={cn("transition-transform", advanced && "rotate-180")} />
        </button>
        {advanced && (
          <div className="space-y-3 border-t border-line p-3.5">
            {!editing && isCredit && selectedCard && date && (
              <InvoiceMonthSelect card={selectedCard} date={date} installments={type === "expense" ? installments : 1} {...register("invoiceOffset")} />
            )}
            {!isTransfer && (
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm text-fg-secondary">
                  <input type="checkbox" className="h-4 w-4 accent-brand" {...register("isReceivable")} />
                  Valor a receber <span className="text-xs">(alguém vai me reembolsar)</span>
                </label>
                {isReceivable && (
                  <div className="grid grid-cols-1 gap-3 xs:grid-cols-2">
                    <Input label="Quem deve" placeholder="Ex: João" {...register("debtorName")} />
                    <Input label="Previsão" type="date" {...register("competenceDate")} />
                  </div>
                )}
              </div>
            )}
            <Input label="Observação" placeholder="Opcional" {...register("notes")} />
          </div>
        )}
      </div>

      {/* Celular: botão principal ocupa a linha de cima; desktop: tudo à direita. */}
      <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:justify-end sm:gap-3">
        <Button type="submit" loading={creating || updating} className="col-span-2 sm:order-last">
          {editing ? "Salvar alterações" : "Criar lançamento"}
        </Button>
        <Button type="button" variant="secondary" onClick={onClose} className={cn(editing && "col-span-2")}>Cancelar</Button>
        {!editing && (
          // type="button": o Enter num campo aciona o botão principal, não este.
          <Button type="button" variant="secondary" disabled={creating} onClick={handleSubmit((d) => submit(d, true))}>
            Salvar e novo
          </Button>
        )}
      </div>
    </form>
  );
}
