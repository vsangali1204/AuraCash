import { cn, INVOICE_STATUS_LABELS } from "@/lib/utils";

export function invoiceStatusConfig(status: string) {
  return (
    {
      open:    { bg: "bg-info-muted text-info",    dot: "bg-info" },
      closed:  { bg: "bg-warning-muted text-warning",  dot: "bg-warning" },
      partial: { bg: "bg-brand-muted text-brand-soft", dot: "bg-brand-soft" },
      paid:    { bg: "bg-positive-muted text-positive", dot: "bg-positive" },
    }[status] ?? { bg: "bg-raised text-fg-muted", dot: "bg-fg-muted" }
  );
}

export function InvoiceStatusBadge({ status }: { status: string }) {
  const cfg = invoiceStatusConfig(status);
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", cfg.bg)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", cfg.dot)} />
      {INVOICE_STATUS_LABELS[status] ?? status}
    </span>
  );
}
