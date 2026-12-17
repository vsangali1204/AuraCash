import { cn } from "@/lib/utils";
import { useId } from "react";

interface LogoProps {
  variant?: "mark" | "full";
  className?: string;
}

export function Logo({ variant = "mark", className }: LogoProps) {
  const gradientId = useId();
  return (
    <span role="img" aria-label="Cash" className={cn("inline-flex items-center gap-2.5", className)}>
      <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop stopColor="#7C5CFF" />
            <stop offset="1" stopColor="#4F2BE0" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill={`url(#${gradientId})`} />
        <path
          d="M22.4 11.2A8 8 0 1 0 22.4 20.8"
          fill="none"
          stroke="#fff"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <circle cx="22.6" cy="16" r="2.3" fill="#3DDC97" />
      </svg>
      {variant === "full" && (
        <span aria-hidden="true" className="font-display text-xl font-bold tracking-tight text-fg">
          Cash
        </span>
      )}
    </span>
  );
}
