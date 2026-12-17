import { LayoutDashboard, FileText, RefreshCw, Users, Plus } from "lucide-react";
import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";

interface BottomNavProps {
  onNewTransaction: () => void;
}

const leftItems = [
  { to: "/", icon: LayoutDashboard, label: "Início", end: true },
  { to: "/invoices", icon: FileText, label: "Faturas" },
];

const rightItems = [
  { to: "/recurrences", icon: RefreshCw, label: "Recorrências" },
  { to: "/receivables", icon: Users, label: "A Receber" },
];

function NavItem({ to, icon: Icon, label, end }: (typeof leftItems)[number]) {
  return (
    <NavLink to={to} end={end} className="flex flex-1 flex-col items-center justify-center gap-0.5">
      {({ isActive }) => (
        <>
          <span
            className={cn(
              "flex h-8 w-10 items-center justify-center rounded-2xl transition-all duration-150",
              isActive ? "bg-brand-muted" : ""
            )}
          >
            <Icon size={19} strokeWidth={isActive ? 2.25 : 1.75} className={cn("transition-colors", isActive ? "text-brand-soft" : "text-fg-muted")} />
          </span>
          <span className={cn("text-[10px] font-medium transition-colors", isActive ? "font-semibold text-brand-soft" : "text-fg-muted")}>
            {label}
          </span>
        </>
      )}
    </NavLink>
  );
}

export function BottomNav({ onNewTransaction }: BottomNavProps) {
  return (
    <nav aria-label="Navegação principal" className="safe-bottom fixed bottom-0 left-0 right-0 z-40 flex h-[calc(4.5rem+env(safe-area-inset-bottom))] items-stretch border-t border-line bg-card/95 backdrop-blur md:hidden">
      {leftItems.map((item) => <NavItem key={item.to} {...item} />)}

      {/* Acesso rápido — abre direto o formulário de novo lançamento, de qualquer página */}
      <button
        onClick={onNewTransaction}
        aria-label="Novo lançamento"
        className="flex flex-1 flex-col items-center justify-center"
      >
        <span className="flex h-12 w-12 -translate-y-2 items-center justify-center rounded-2xl bg-brand shadow-glow active:bg-brand-hover">
          <Plus size={22} className="text-brand-fg" />
        </span>
      </button>

      {rightItems.map((item) => <NavItem key={item.to} {...item} />)}
    </nav>
  );
}
