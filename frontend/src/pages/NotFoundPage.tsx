import { Link } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-4 py-24 text-center">
      <div aria-hidden="true">
        <Logo variant="mark" />
      </div>
      <p className="font-display text-7xl font-bold tabular-nums text-brand-soft">404</p>
      <h1 className="font-display text-xl font-semibold text-fg">Página não encontrada</h1>
      <p className="text-sm text-fg-secondary">A página que você está procurando não existe.</p>
      <Link
        to="/"
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-raised px-4 text-sm font-medium text-fg-secondary transition-all hover:bg-hover hover:text-fg"
      >
        Voltar ao início
      </Link>
    </div>
  );
}
