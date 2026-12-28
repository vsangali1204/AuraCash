import { useMutation, useQuery } from "@apollo/client";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { Plus, Pencil, Trash2, CreditCard as CardIcon, ChevronDown, ChevronUp, DollarSign } from "lucide-react";
import { z } from "zod";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { InvoiceStatusBadge } from "@/components/ui/InvoiceStatusBadge";
import { PayInvoiceModal } from "@/components/PayInvoiceModal";
import {
  CREDIT_CARDS_QUERY, INVOICES_QUERY,
  CREATE_CREDIT_CARD_MUTATION, UPDATE_CREDIT_CARD_MUTATION,
  DELETE_CREDIT_CARD_MUTATION,
} from "@/graphql/queries/creditCards";
import { INVOICE_TRANSACTIONS_QUERY } from "@/graphql/queries/transactions";
import { ACCOUNTS_QUERY } from "@/graphql/queries/accounts";
import {
  cn, formatCurrency, formatDate, formatMonthYear,
  CREDIT_CARD_BRAND_LABELS,
} from "@/lib/utils";
import type { Account, CreditCard, Invoice, Transaction } from "@/types";

const cardSchema = z.object({
  name: z.string().min(1, "Nome obrigatório"),
  brand: z.string(),
  totalLimit: z.coerce.number().positive("Limite deve ser positivo"),
  closingDay: z.coerce.number().min(1).max(31),
  dueDay: z.coerce.number().min(1).max(31),
  accountId: z.string().optional(),
});

type CardFormData = z.infer<typeof cardSchema>;

const BRAND_OPTIONS = Object.entries(CREDIT_CARD_BRAND_LABELS).map(([v, l]) => ({ value: v, label: l }));
const DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));

export function CreditCardsPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<CreditCard | null>(null);
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [payAccountId, setPayAccountId] = useState<string | null>(null);

  const { data: cardsData, loading } = useQuery<{ creditCards: CreditCard[] }>(CREDIT_CARDS_QUERY);
  const { data: accountsData } = useQuery<{ accounts: Account[] }>(ACCOUNTS_QUERY);
  const { data: invoicesData } = useQuery<{ invoices: Invoice[] }>(INVOICES_QUERY, {
    variables: { creditCardId: expandedCard },
    skip: !expandedCard,
  });

  const cards = cardsData?.creditCards ?? [];
  const accounts = accountsData?.accounts ?? [];
  const invoices = invoicesData?.invoices ?? [];
  const accountOptions = [
    { value: "", label: "Nenhuma" },
    ...accounts.map((a) => ({ value: a.id, label: a.name })),
  ];

  const cardForm = useForm<CardFormData>({
    resolver: zodResolver(cardSchema),
    defaultValues: { brand: "visa", totalLimit: 0, closingDay: 1, dueDay: 10, accountId: "" },
  });

  const [createCard, { loading: creating }] = useMutation(CREATE_CREDIT_CARD_MUTATION, {
    refetchQueries: [CREDIT_CARDS_QUERY],
    onCompleted: () => { toast.success("Cartão criado!"); closeCardModal(); },
    onError: (e) => toast.error(e.message),
  });

  const [updateCard, { loading: updating }] = useMutation(UPDATE_CREDIT_CARD_MUTATION, {
    refetchQueries: [CREDIT_CARDS_QUERY],
    onCompleted: () => { toast.success("Cartão atualizado!"); closeCardModal(); },
    onError: (e) => toast.error(e.message),
  });

  const [deleteCard, { loading: deleting }] = useMutation(DELETE_CREDIT_CARD_MUTATION, {
    refetchQueries: [CREDIT_CARDS_QUERY],
    onCompleted: () => { toast.success("Cartão removido!"); setDeleteId(null); },
    onError: (e) => toast.error(e.message),
  });

  function openPay(inv: Invoice, cardAccountId?: string | null) {
    setPayingInvoice(inv);
    setPayAccountId(cardAccountId ?? null);
  }

  function openCreate() {
    setEditing(null);
    cardForm.reset({ brand: "visa", totalLimit: 0, closingDay: 1, dueDay: 10, accountId: "" });
    setModalOpen(true);
  }

  function openEdit(card: CreditCard) {
    setEditing(card);
    cardForm.reset({
      name: card.name, brand: card.brand,
      totalLimit: card.totalLimit, closingDay: card.closingDay,
      dueDay: card.dueDay, accountId: card.accountId ?? "",
    });
    setModalOpen(true);
  }

  function closeCardModal() { setModalOpen(false); setEditing(null); }

  function onCardSubmit(data: CardFormData) {
    const input = { ...data, accountId: data.accountId || null };
    if (editing) updateCard({ variables: { input: { id: editing.id, ...input } } });
    else createCard({ variables: { input } });
  }

  function onPayClose() {
    setPayingInvoice(null);
    setPayAccountId(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-fg sm:text-2xl">Cartões de Crédito</h1>
          <p className="mt-1 text-sm text-fg-secondary">{cards.length} {cards.length === 1 ? "cartão cadastrado" : "cartões cadastrados"}</p>
        </div>
        <Button onClick={openCreate} className="w-full sm:w-auto"><Plus size={16} /> Novo cartão</Button>
      </div>

      {loading ? (
        <div className="space-y-4">{[...Array(2)].map((_, i) => <div key={i} className="h-36 animate-pulse rounded-xl bg-card" />)}</div>
      ) : cards.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-16">
          <CardIcon size={40} className="text-fg-muted" />
          <p className="text-sm text-fg-muted">Nenhum cartão cadastrado.</p>
          <Button onClick={openCreate}><Plus size={16} /> Adicionar cartão</Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {cards.map((card) => {
            const usedPercent = Math.min(100, ((card.totalLimit - card.availableLimit) / card.totalLimit) * 100);
            const isExpanded = expandedCard === card.id;

            return (
              <Card key={card.id} padding="none" className="overflow-hidden">
                {/* Card header */}
                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-muted">
                        <CardIcon size={20} className="text-brand-soft" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-fg">{card.name}</p>
                        <p className="text-xs text-fg-muted sm:truncate">
                          {CREDIT_CARD_BRAND_LABELS[card.brand]} · Fecha dia {card.closingDay} · Vence dia {card.dueDay}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button onClick={() => openEdit(card)} aria-label={`Editar ${card.name}`} className="tap-target rounded-lg p-1.5 text-fg-muted hover:bg-hover hover:text-fg transition-colors"><Pencil size={14} /></button>
                      <button onClick={() => setDeleteId(card.id)} aria-label={`Excluir ${card.name}`} className="tap-target rounded-lg p-1.5 text-fg-muted hover:bg-negative-muted hover:text-negative transition-colors"><Trash2 size={14} /></button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-fg-muted">Limite total</p>
                      <p className="truncate text-[13px] font-semibold tabular-nums text-fg sm:text-sm">{formatCurrency(card.totalLimit)}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-fg-muted">Disponível</p>
                      <p className="truncate text-[13px] font-semibold tabular-nums text-positive sm:text-sm">{formatCurrency(card.availableLimit)}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-fg-muted">Utilizado</p>
                      <p className="truncate text-[13px] font-semibold tabular-nums text-warning sm:text-sm">{formatCurrency(card.totalLimit - card.availableLimit)}</p>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="h-1.5 rounded-full bg-line">
                      <div className="h-1.5 rounded-full bg-brand transition-all" style={{ width: `${usedPercent}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-fg-muted">{usedPercent.toFixed(0)}% utilizado</p>
                  </div>

                  {card.currentInvoice && (
                    <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas p-3">
                      <div>
                        <p className="text-xs text-fg-muted">Fatura atual ({formatMonthYear(card.currentInvoice.referenceMonth)})</p>
                        <p className="text-sm font-semibold tabular-nums text-fg">{formatCurrency(card.currentInvoice.totalAmount)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <InvoiceStatusBadge status={card.currentInvoice.status} />
                        {card.currentInvoice.status !== "paid" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openPay(card.currentInvoice!, card.accountId)}
                          >
                            <DollarSign size={12} /> Pagar
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Toggle faturas */}
                <button
                  onClick={() => setExpandedCard(isExpanded ? null : card.id)}
                  className="flex w-full items-center justify-between border-t border-line px-5 py-3 text-xs text-fg-muted hover:bg-hover hover:text-fg-secondary transition-colors"
                >
                  <span>Ver histórico de faturas</span>
                  {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>

                {isExpanded && (
                  <div className="border-t border-line p-4">
                    {invoices.length === 0 ? (
                      <p className="text-center text-sm text-fg-muted py-4">Nenhuma fatura.</p>
                    ) : (
                      <div className="space-y-2">
                        {invoices.map((inv) => (
                          <InvoiceRow key={inv.id} invoice={inv} onPay={(inv) => openPay(inv, card.accountId)} />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Card create/edit modal */}
      <Modal open={modalOpen} onClose={closeCardModal} title={editing ? "Editar cartão" : "Novo cartão"} closeOnBackdropClick={!cardForm.formState.isDirty}>
        <form onSubmit={cardForm.handleSubmit(onCardSubmit)} className="space-y-4">
          <Input label="Nome do cartão" placeholder="Ex: Nubank Mastercard" error={cardForm.formState.errors.name?.message} {...cardForm.register("name")} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="Bandeira" options={BRAND_OPTIONS} {...cardForm.register("brand")} />
            <Input label="Limite total (R$)" type="number" step="0.01" error={cardForm.formState.errors.totalLimit?.message} {...cardForm.register("totalLimit")} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Select label="Dia fechamento" options={DAY_OPTIONS} {...cardForm.register("closingDay")} />
            <Select label="Dia vencimento" options={DAY_OPTIONS} {...cardForm.register("dueDay")} />
          </div>
          <Select label="Conta para pagamento da fatura" options={accountOptions} {...cardForm.register("accountId")} />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={closeCardModal}>Cancelar</Button>
            <Button type="submit" loading={creating || updating}>{editing ? "Salvar" : "Criar cartão"}</Button>
          </div>
        </form>
      </Modal>

      {/* Pay invoice modal */}
      <PayInvoiceModal
        invoice={payingInvoice}
        accounts={accounts}
        defaultAccountId={payAccountId}
        onClose={onPayClose}
      />

      {/* Delete modal */}
      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Excluir cartão" size="sm" closeOnBackdropClick={false}>
        <p className="text-sm text-fg-secondary">
          Tem certeza?{" "}
          <span className="font-semibold text-negative">Todas as faturas e lançamentos deste cartão serão apagados permanentemente — essa ação não pode ser desfeita.</span>
        </p>
        <div className="mt-4 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancelar</Button>
          <Button variant="danger" loading={deleting} onClick={() => deleteId && deleteCard({ variables: { id: deleteId } })}>Excluir</Button>
        </div>
      </Modal>
    </div>
  );
}

function InvoiceRow({ invoice, onPay }: { invoice: Invoice; accountOptions?: {value: string; label: string}[]; onPay: (inv: Invoice) => void }) {
  const [showTx, setShowTx] = useState(false);
  const { data, loading } = useQuery<{ invoiceTransactions: Transaction[] }>(INVOICE_TRANSACTIONS_QUERY, {
    variables: { invoiceId: invoice.id },
    skip: !showTx,
  });
  const txs = data?.invoiceTransactions ?? [];

  return (
    <div className="rounded-lg border border-line">
      <div className="flex items-center justify-between p-3">
        <div>
          <p className="text-sm font-medium text-fg">{formatMonthYear(invoice.referenceMonth)}</p>
          <p className="text-xs text-fg-muted">Vence {formatDate(invoice.dueDate)}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-sm font-semibold tabular-nums text-fg">{formatCurrency(invoice.totalAmount)}</p>
            <InvoiceStatusBadge status={invoice.status} />
          </div>
          {invoice.status !== "paid" && (
            <Button size="sm" variant="secondary" aria-label="Pagar fatura" onClick={() => onPay(invoice)}><DollarSign size={12} /></Button>
          )}
          <button
            onClick={() => setShowTx((v) => !v)}
            aria-label={showTx ? "Ocultar lançamentos" : "Ver lançamentos"}
            aria-expanded={showTx}
            className="tap-target rounded p-1.5 text-fg-muted hover:text-fg"
          >
            {showTx ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>
      {showTx && (
        <div className="border-t border-line px-3 pb-3 pt-2 space-y-1">
          {loading ? (
            <div className="space-y-1.5 py-1">
              {[...Array(2)].map((_, i) => <div key={i} className="h-4 animate-pulse rounded bg-hover" />)}
            </div>
          ) : txs.length === 0 ? (
            <p className="text-xs text-fg-muted">Nenhum lançamento.</p>
          ) : txs.map((t) => (
            <div key={t.id} className="flex items-center justify-between gap-3 text-xs py-1">
              <span className="text-fg-secondary">{t.description}</span>
              <span className={cn("shrink-0 font-medium tabular-nums", t.transactionType === "income" ? "text-positive" : "text-fg")}>
                {t.transactionType === "income" && "+"}{formatCurrency(t.amount)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
