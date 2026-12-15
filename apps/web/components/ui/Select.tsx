import React from "react";
import { cn } from "@/lib/utils";

interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

interface SelectProps
  extends Omit<React.HTMLAttributes<HTMLSelectElement>, "onChange" | "value"> {
  options: SelectOption[];
  value: string | number;
  onChange: (value: string | number) => void;
  className?: string;
  disabled?: boolean;
}

/** Select component với dark mode support */
export function Select({
  className,
  options,
  value,
  onChange,
  disabled,
  ...props
}: SelectProps) {
  return (
    <select
      className={cn(
        "block w-full rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] focus:border-[var(--primary)] focus:bg-[var(--surface-3)] disabled:bg-[var(--surface-disabled)] disabled:text-[var(--text-2)] cursor-not-allowed",
        className
      )}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      {...props}
    >
      <option value="" disabled>
        Chọn mục...
      </option>
      {options.map((option) => (
        <option
          key={option.value}
          value={option.value}
          disabled={option.disabled}
        >
          {option.label}
        </option>
      ))}
    </select>
  );
}