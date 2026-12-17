import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Wallet,
  Tag,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  RefreshCw,
  Users,
  Calendar,
  BarChart2,
  Calculator,
  Target,
  X,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
}

const navGroups = [
  {
    label: "Principal",
    items: [
      { to: "/", icon: LayoutDashboard, label: "Dashboard", end: true },
      { to: "/accounts", icon: Wallet, label: "Contas" },
      { to: "/transactions", icon: ArrowLeftRight, label: "Lançamentos" },
    ],
  },
  {
    label: "Crédito",
    items: [
      { to: "/credit-cards", icon: CreditCard, label: "Cartões" },
      { to: "/invoices", icon: FileText, label: "Faturas" },
    ],
  },
  {
    label: "Gestão",
    items: [
      { to: "/categories", icon: Tag, label: "Categorias" },
      { to: "/recurrences", icon: RefreshCw, label: "Recorrências" },
      { to: "/receivables", icon: Users, label: "A Receber" },
      { to: "/goals", icon: Target, label: "Metas" },
      { to: "/calendar", icon: Calendar, label: "Calendário" },
      { to: "/reports", icon: BarChart2, label: "Relatórios" },
    ],
  },
  {
    label: "Ferramentas",
    items: [
      { to: "/simulator", icon: Calculator, label: "Simulador" },
    ],
  },
];

function SidebarContent({
  collapsed,
  onToggle,
  onItemClick,
  showToggle = true,
}: {
  collapsed: boolean;
  onToggle: () => void;
  onItemClick?: () => void;
  showToggle?: boolean;
}) {
  return (
    <>
      {/* Logo */}
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-line px-4",
          collapsed ? "justify-center" : ""
        )}
      >
        <Logo variant={collapsed ? "mark" : "full"} />
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-3">
        {navGroups.map((group, gi) => (
          <div key={gi}>
            {!collapsed && (
              <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-fg-muted">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map(({ to, icon: Icon, label, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  title={collapsed ? label : undefined}
                  onClick={onItemClick}
                  className={({ isActive }) =>
                    cn(
                      "relative flex min-h-10 items-center rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150",
                      collapsed ? "justify-center" : "gap-3",
                      isActive
                        ? "bg-brand-muted font-semibold text-fg"
                        : "text-fg-secondary hover:bg-hover hover:text-fg"
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        size={17}
                        className={cn(
                          "shrink-0 transition-colors",
                          isActive ? "text-brand-soft" : ""
                        )}
                        strokeWidth={isActive ? 2.25 : 1.75}
                      />
                      {!collapsed && <span className="truncate">{label}</span>}
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand-soft"
                        />
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Toggle (desktop only) */}
      {showToggle && (
        <div className="shrink-0 border-t border-line p-2">
          <button
            onClick={onToggle}
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
            aria-expanded={!collapsed}
            className="flex w-full items-center justify-center rounded-lg p-2 text-fg-muted hover:bg-hover hover:text-fg transition-colors"
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>
      )}
    </>
  );
}

export function Sidebar({ collapsed, onToggle, mobileOpen, onMobileClose }: SidebarProps) {
  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden md:flex h-full flex-col border-r border-line bg-card transition-all duration-300",
          collapsed ? "w-16" : "w-56"
        )}
      >
        <SidebarContent collapsed={collapsed} onToggle={onToggle} />
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-canvas/75 backdrop-blur-sm"
            onClick={onMobileClose}
          />
          <aside className="relative flex h-full w-64 flex-col border-r border-line bg-card">
            <button
              onClick={onMobileClose}
              aria-label="Fechar menu"
              className="absolute right-2 top-2.5 flex h-11 w-11 items-center justify-center rounded-lg text-fg-muted hover:bg-hover hover:text-fg transition-colors"
            >
              <X size={17} />
            </button>
            <SidebarContent
              collapsed={false}
              onToggle={onToggle}
              onItemClick={onMobileClose}
              showToggle={false}
            />
          </aside>
        </div>
      )}
    </>
  );
}
