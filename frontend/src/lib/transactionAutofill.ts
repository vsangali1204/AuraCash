import type { Transaction } from "@/types";

/** Tipo de lançamento escolhido no formulário. */
export type TxType = "expense" | "income" | "transfer";

/** Preferências lembradas do último lançamento, por tipo (despesa/receita/transferência). */
export interface LastUsed {
  paymentMethod?: string;
  accountId?: string;
  creditCardId?: string;
  transferAccountId?: string;
}

const STORAGE_KEY = "auracash-ultimo-lancamento";

export function loadLastUsed(type: TxType): LastUsed {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, LastUsed>;
    return all[type] ?? {};
  } catch {
    return {};
  }
}

export function saveLastUsed(type: TxType, value: LastUsed) {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, LastUsed>;
    all[type] = value;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // localStorage indisponível (modo privado etc.): só não lembra.
  }
}

/** Minúsculas, sem acento e sem espaços repetidos — para comparar descrições. */
export function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Um lançamento anterior que serve de modelo para o novo. */
export interface Suggestion {
  description: string;
  transactionType: TxType;
  paymentMethod: string;
  amount: number;
  accountId?: string;
  creditCardId?: string;
  transferAccountId?: string;
  categoryId?: string;
  /** Quantas vezes a descrição aparece no histórico (para ordenar). */
  uses: number;
}

/** Agrupa o histórico por descrição, guardando o lançamento mais recente de cada uma.
 *  O histórico chega do mais novo para o mais antigo. */
export function buildSuggestions(history: Transaction[]): Suggestion[] {
  const byKey = new Map<string, Suggestion>();
  for (const t of history) {
    if (t.isPendingRecurrence || t.isPartialRemainder) continue;
    const key = normalize(t.description);
    if (!key) continue;
    const existing = byKey.get(key);
    if (existing) {
      existing.uses += 1;
      continue;
    }
    byKey.set(key, {
      description: t.description,
      transactionType: t.transactionType as TxType,
      paymentMethod: t.paymentMethod,
      amount: t.amount,
      accountId: t.account?.id,
      creditCardId: t.creditCard?.id,
      transferAccountId: t.transferAccount?.id,
      categoryId: t.category?.id,
      uses: 1,
    });
  }
  return [...byKey.values()];
}

/** Sugestões para o texto digitado: primeiro as que começam com ele, depois as que
 *  o contêm; dentro de cada grupo, as mais usadas. Ignora a que já é idêntica. */
export function matchSuggestions(all: Suggestion[], typed: string, type: TxType, limit = 5): Suggestion[] {
  const q = normalize(typed);
  if (q.length < 2) return [];
  return all
    .filter((s) => s.transactionType === type)
    .map((s) => ({ s, n: normalize(s.description) }))
    .filter(({ n }) => n !== q && n.includes(q))
    .sort((a, b) => Number(b.n.startsWith(q)) - Number(a.n.startsWith(q)) || b.s.uses - a.s.uses)
    .slice(0, limit)
    .map(({ s }) => s);
}

/** Lançamento anterior com exatamente esta descrição (ignorando acento e caixa). */
export function exactSuggestion(all: Suggestion[], typed: string, type: TxType): Suggestion | undefined {
  const q = normalize(typed);
  if (!q) return undefined;
  return all.find((s) => s.transactionType === type && normalize(s.description) === q);
}

/** Categoria mais provável para uma descrição nova: a do lançamento anterior que
 *  compartilha a primeira palavra significativa (ex.: "Uber centro" → "Uber aeroporto"). */
export function guessCategory(all: Suggestion[], typed: string, type: TxType): string | undefined {
  const words = normalize(typed).split(" ").filter((w) => w.length >= 3);
  if (!words.length) return undefined;
  const counts = new Map<string, number>();
  for (const s of all) {
    if (s.transactionType !== type || !s.categoryId) continue;
    const first = normalize(s.description).split(" ").find((w) => w.length >= 3);
    if (first && first === words[0]) counts.set(s.categoryId, (counts.get(s.categoryId) ?? 0) + s.uses);
  }
  let best: string | undefined;
  let bestCount = 0;
  for (const [id, c] of counts) if (c > bestCount) { best = id; bestCount = c; }
  return best;
}
