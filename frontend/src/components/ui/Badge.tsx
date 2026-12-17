import { cn } from "@/lib/utils";
import { type HTMLAttributes } from "react";

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "income" | "expense" | "transfer" | "neutral";
}

export function Badge({ className, variant = "default", children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        {
          "bg-brand-muted text-brand-soft": variant === "default",
          "bg-positive-muted text-positive": variant === "income",
          "bg-negative-muted text-negative": variant === "expense",
          "bg-info-muted text-info": variant === "transfer",
          "bg-raised text-fg-secondary": variant === "neutral",
        },
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
