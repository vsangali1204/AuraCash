import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Desative quando o conteúdo tiver um formulário com alterações não salvas, pra evitar perder dados num clique acidental fora do modal. */
  closeOnBackdropClick?: boolean;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({
  open,
  onClose,
  title,
  children,
  size = "md",
  closeOnBackdropClick = true,
}: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(open);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Captura o elemento focado antes do modal abrir (ainda durante o render,
  // antes do DOM do modal existir) pra devolver o foco a ele quando fechar.
  if (open && !wasOpen.current) {
    previouslyFocused.current = document.activeElement as HTMLElement | null;
  }
  wasOpen.current = open;

  useEffect(() => {
    if (!open) return;

    document.body.style.overflow = "hidden";
    // Só assume o foco se nada dentro do modal já estiver focado (ex.: um
    // campo com autoFocus) — senão essa troca de foco compete com o
    // autoFocus do campo e some o cursor assim que o usuário começa a digitar.
    if (panelRef.current && !panelRef.current.contains(document.activeElement)) {
      panelRef.current.focus();
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab" && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = "";
      previouslyFocused.current?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="absolute inset-0 bg-canvas/75 backdrop-blur-sm"
        onClick={closeOnBackdropClick ? onClose : undefined}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={cn(
          "relative z-10 flex flex-col w-full bg-card shadow-pop outline-none",
          // Mobile: slide up from bottom, rounded top corners only
          "rounded-t-2xl sm:rounded-2xl",
          // Border only on desktop (cleaner mobile look)
          "border-0 sm:border sm:border-line",
          // Max height with scroll
          // dvh acompanha a barra do navegador e evita rodapé cortado no celular
          "max-h-[92vh] supports-[height:100dvh]:max-h-[92dvh] sm:max-h-[90vh]",
          {
            "sm:max-w-sm": size === "sm",
            "sm:max-w-md": size === "md",
            "sm:max-w-2xl": size === "lg",
          }
        )}
      >
        {/* Drag handle — mobile only */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden shrink-0">
          <div className="h-1 w-10 rounded-full bg-line-strong" />
        </div>

        {title && (
          <div className="flex items-center justify-between border-b border-line px-4 py-2 sm:px-6 sm:py-4 shrink-0">
            <h2 id={titleId} className="font-display text-base font-semibold text-fg">{title}</h2>
            <button
              onClick={onClose}
              aria-label="Fechar"
              className="tap-target -mr-2 rounded-lg p-2 text-fg-secondary hover:bg-hover hover:text-fg transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        )}
        <div className="overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6">{children}</div>
      </div>
    </div>
  );
}
