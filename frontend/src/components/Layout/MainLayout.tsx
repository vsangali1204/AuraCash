import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";
import { BottomNav } from "./BottomNav";
import { TransactionModal } from "@/components/transactions/TransactionModal";

export function MainLayout() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("auracash-sidebar-collapsed") === "true");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickTransactionOpen, setQuickTransactionOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem("auracash-sidebar-collapsed", String(collapsed));
  }, [collapsed]);

  return (
    <div className="flex h-screen supports-[height:100dvh]:h-dvh overflow-hidden bg-canvas">
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
        mobileOpen={mobileMenuOpen}
        onMobileClose={() => setMobileMenuOpen(false)}
      />
      <div className="flex flex-1 flex-col overflow-hidden min-w-0">
        <Navbar onMobileMenuToggle={() => setMobileMenuOpen((v) => !v)} onNewTransaction={() => setQuickTransactionOpen(true)} />
        {/* o padding inferior reserva espaço para o BottomNav no mobile */}
        <main className="flex-1 overflow-y-auto p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:p-6 md:pb-8 lg:p-8">
          <div className="mx-auto w-full max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>
      <BottomNav onNewTransaction={() => setQuickTransactionOpen(true)} />
      <TransactionModal open={quickTransactionOpen} onClose={() => setQuickTransactionOpen(false)} />
    </div>
  );
}
