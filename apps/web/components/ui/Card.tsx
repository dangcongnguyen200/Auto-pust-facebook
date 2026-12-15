import React from "react";
import { cn } from "@/lib/utils";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
}

/** Card component với dark mode support */
export function Card({ className, children, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-sm",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/** Card header */
export function CardHeader({ className, children, ...props }: any) {
  return (
    <div className={cn("px-py", className)} {...props}>
      {children}
    </div>
  );
}

/** Card title */
export function CardTitle({ className, children, ...props }: any) {
  return (
    <h3 className={cn("text-lg font-medium text-[var(--foreground)]", className)} {...props}>
      {children}
    </h3>
  );
}

/** Card content */
export function CardContent({ className, children, ...props }: any) {
  return (
    <p className={cn("text-sm text-[var(--text-2)] leading-relaxed", className)} {...props}>
      {children}
    </p>
  );
}

/** Card footer */
export function CardFooter({ className, children, ...props }: any) {
  return (
    <div className={cn("pt-px flex flex-row-reverse", className)} {...props}>
      {children}
    </div>
  );
}