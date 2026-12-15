import React from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean;
  variant?:
    | "default"
    | "primary"
    | "secondary"
    | "destructive"
    | "outline"
    | "ghost";
  size?: "default" | "sm" | "lg" | "icon";
  className?: string;
}

/** Button component với dark mode support */
export function Button({ className, variant = "primary", size = "default", asChild = false, ...props }: ButtonProps) {
  const variants = {
    default: "bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-secondary)]",
    primary: `bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)]`,
    secondary: "bg-[var(--secondary)] text-[var(--foreground)] hover:bg-[var(--secondary)]/90",
    destructive: "bg-[var(--error)] text-white hover:bg-[var(--error)]/90",
    outline: "border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--surface-secondary)]",
    ghost: "hover:bg-[var(--surface-secondary)]",
  };

  const sizes = {
    default: "px-4 py-2",
    sm: "px-3 py-1 text-sm",
    lg: "px-6 py-3",
    icon: "w-10 h-10",
  };

  const variantClass = variants[variant] || variants.primary;
  const sizeClass = sizes[size] || sizes.default;

  return asChild ? (
    <button className={className} {...props}>
      {props.children}
    </button>
  ) : (
    <button
      className={cn(
        `inline-flex items-center justify-center rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] disabled:opacity-50 disabled:pointer-events-none`,
        variantClass,
        sizeClass,
        className
      )}
      {...props}
    />
  );
}