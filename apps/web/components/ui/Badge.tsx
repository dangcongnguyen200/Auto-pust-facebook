import React from "react";
import { cn } from "@/lib/utils";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?:
    | "default"
    | "primary"
    | "secondary"
    | "success"
    | "warning"
    | "destructive";
}

/** Badge component với dark mode support */
export function Badge({ className, variant = "default", children, ...props }: BadgeProps) {
  const variants = {
    default: "bg-[var(--surface)] text-[var(--foreground)]",
    primary: "bg-[var(--primary)] text-white",
    secondary: "bg-[var(--secondary)] text-[var(--foreground)]",
    success: "bg-[var(--success)] text-white",
    warning: "bg-[var(--warning)] text-[var(--foreground)]",
    destructive: "bg-[var(--error)] text-white",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        variants[variant] || variants.default,
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}