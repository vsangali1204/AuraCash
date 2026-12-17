import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";

interface AuthShellProps {
  subtitle: string;
  children: ReactNode;
}

/** Moldura compartilhada das telas de autenticação: logo, título, subtítulo e card. */
export function AuthShell({ subtitle, children }: AuthShellProps) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-canvas px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: "radial-gradient(circle at 50% 0%, rgb(var(--brand) / 0.18), transparent 45%)" }}
      />
      <div className="relative w-full max-w-sm">
        <div className="mb-8 text-center">
          <div aria-hidden="true" className="mb-4 flex justify-center">
            <Logo variant="mark" className="[&>svg]:h-14 [&>svg]:w-14" />
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-fg">Cash</h1>
          <p className="mt-1 text-sm text-fg-secondary">{subtitle}</p>
        </div>
        <div className="rounded-2xl border border-line bg-card p-6 shadow-pop sm:p-7">{children}</div>
      </div>
    </div>
  );
}
