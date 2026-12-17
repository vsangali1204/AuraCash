import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { LogOut, Menu, ChevronDown, Plus } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useLocation } from "react-router-dom";

const pageTitles: Record<string, string> = {
  "/": "Dashboard",
  "/accounts": "Contas",
  "/transactions": "Lançamentos",
  "/categories": "Categorias",
  "/credit-cards": "Cartões de Crédito",
  "/invoices": "Faturas",
  "/recurrences": "Recorrências",
  "/receivables": "A Receber",
  "/goals": "Metas",
  "/calendar": "Calendário",
  "/reports": "Relatórios",
  "/simulator": "Simulador",
};

function getInitials(name?: string) {
  if (!name) return "?";
  const parts = name.trim().split(" ");
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface NavbarProps {
  onMobileMenuToggle: () => void;
  onNewTransaction: () => void;
}

export function Navbar({ onMobileMenuToggle, onNewTransaction }: NavbarProps) {
  const { user, logout } = useAuthStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();

  const pageTitle = pageTitles[location.pathname] ?? "Cash";
  const initials = getInitials(user?.name);
  const firstName = user?.name?.split(" ")[0] ?? "";

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-line bg-card/95 px-4 backdrop-blur md:px-6 lg:px-8">
      {/* Left */}
      <div className="flex items-center gap-3">
        <button
          onClick={onMobileMenuToggle}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-fg-secondary hover:bg-hover hover:text-fg transition-colors md:hidden"
          aria-label="Abrir menu"
        >
          <Menu size={20} />
        </button>
        <h1 className="font-display text-sm font-semibold text-fg md:hidden">{pageTitle}</h1>
      </div>

      {/* Right — ação rápida + user menu */}
      <div className="flex items-center gap-2">
        <button
          onClick={onNewTransaction}
          aria-label="Novo lançamento"
          title="Novo lançamento"
          className="hidden min-h-10 items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-fg shadow-glow transition-all hover:bg-brand-hover sm:flex"
        >
          <Plus size={15} /> Novo
        </button>

        <div className="relative" ref={menuRef}>
        <button
          onClick={() => setMenuOpen((v) => !v)}
          aria-label={`${initials} ${firstName}, menu do usuário`}
          aria-controls={menuOpen ? "menu-usuario" : undefined}
          aria-expanded={menuOpen}
          className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-2 transition-colors hover:bg-hover"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-brand-hover text-[11px] font-bold text-brand-fg">
            {initials}
          </div>
          <span className="hidden max-w-[100px] truncate text-sm font-medium text-fg-secondary sm:block">
            {firstName}
          </span>
          <ChevronDown
            size={13}
            className={cn(
              "hidden text-fg-muted transition-transform duration-200 sm:block",
              menuOpen && "rotate-180"
            )}
          />
        </button>

        {menuOpen && (
          <div id="menu-usuario" className="absolute right-0 top-full z-50 mt-1.5 w-52 rounded-xl border border-line bg-raised p-1 shadow-pop">
            <div className="flex items-center gap-2.5 px-3 py-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-brand-hover text-xs font-bold text-brand-fg">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-fg">{user?.name}</p>
                <p className="truncate text-[11px] text-fg-muted">{user?.email}</p>
              </div>
            </div>
            <div className="my-1 border-t border-line" />
            <button
              onClick={logout}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-negative transition-colors hover:bg-negative-muted"
            >
              <LogOut size={14} />
              Sair da conta
            </button>
          </div>
        )}
        </div>
      </div>
    </header>
  );
}
