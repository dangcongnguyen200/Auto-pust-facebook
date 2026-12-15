import React from "react";
import { cn } from "@/lib/utils";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  type?: string;
  className?: string;
}

/** Input component với dark mode support */
export function Input({ className, type = "text", ...props }: InputProps) {
  return (
    <input
      type={type}
      className={cn(
        "block w-full rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] placeholder-[var(--foreground-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface-3)] file:bg-[var(--surface)] file:text-[var(--foreground)] hover:border-[var(--primary)]",
        className
      )}
      {...props}
    />
  );
}

/** Input number */
export function NumberInput({ className, min, max, step, ...props }: any) {
  return (
    <input
      type="number"
      className={cn(
        "block w-full rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] focus:border-[var(--primary)] focus:bg-[var(--surface-3)]",
        className
      )}
      min={min}
      max={max}
      step={step}
      {...props}
    />
  );
}

/** Textarea component */
export function Textarea({ className, rows = 3, ...props }: any) {
  return (
    <textarea
      rows={rows}
      className={cn(
        "block w-full rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] placeholder-[var(--foreground-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface-3)] resize-y",
        className
      )}
      {...props}
    />
  );
}