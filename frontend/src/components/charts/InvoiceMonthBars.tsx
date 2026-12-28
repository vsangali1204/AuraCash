import { INVOICE_STATUS_LABELS, cn, formatCurrency, formatMonthYear } from "@/lib/utils";
import { useCenteredItem } from "@/lib/useCenteredItem";

interface InvoiceMonth {
  ym: string;
  totalAmount: number;
  status: string;
}

interface InvoiceMonthBarsProps {
  months: InvoiceMonth[];
  selectedYm: string;
  onSelect: (ym: string) => void;
}

const BAR_AREA = 72;
const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const shortAmount = (value: number) => compact.format(value < 1000 ? Math.round(value) : value);

/** Faturas do cartão mês a mês, em barras. Tocar em uma barra abre a fatura do
 *  mês; a selecionada fica sempre centralizada na faixa. */
export function InvoiceMonthBars({ months, selectedYm, onSelect }: InvoiceMonthBarsProps) {
  const { scrollerRef, itemRef } = useCenteredItem<HTMLButtonElement>(`${months[0]?.ym}-${months.length}-${selectedYm}`);
  const max = Math.max(1, ...months.map((m) => m.totalAmount));

  return (
    <div ref={scrollerRef} role="group" aria-label="Mês da fatura" className="scrollbar-none overflow-x-auto px-2">
      <div className="flex w-max min-w-full">
        {months.map((m, index) => {
          const isSelected = m.ym === selectedYm;
          const [name, year] = formatMonthYear(m.ym).split("/");
          return (
            <button
              key={m.ym}
              ref={isSelected ? itemRef : undefined}
              type="button"
              onClick={() => onSelect(m.ym)}
              aria-pressed={isSelected}
              aria-label={`${name}/${year}, ${formatCurrency(m.totalAmount)}, ${INVOICE_STATUS_LABELS[m.status] ?? m.status}`}
              title={`${name}/${year}: ${formatCurrency(m.totalAmount)}`}
              className="group flex min-w-14 flex-1 flex-col items-center gap-1.5 rounded-lg py-2"
            >
              <span className="flex w-full flex-col items-center justify-end gap-1 border-b border-line" style={{ height: BAR_AREA + 20 }}>
                <span className={cn("whitespace-nowrap text-[11px]", isSelected ? "font-bold text-fg" : "text-fg-muted")}>
                  {shortAmount(m.totalAmount)}
                </span>
                <span
                  className={cn("w-6 rounded-t transition-colors", isSelected ? "bg-brand-soft" : "bg-line-strong/60 group-hover:bg-line-strong")}
                  style={{ height: Math.max(3, (Math.max(0, m.totalAmount) / max) * BAR_AREA) }}
                />
              </span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  isSelected ? "bg-brand text-brand-fg" : "text-fg-secondary"
                )}
              >
                {name}
              </span>
              {/* O ano só aparece onde muda, para não repetir em todas as barras */}
              <span className="h-3.5 text-[10px] leading-none text-fg-muted">
                {(index === 0 || m.ym.endsWith("-01")) && year}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
