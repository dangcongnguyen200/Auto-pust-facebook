import React from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: { className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "animate-pulse bg-[var(--surface)] rounded-md",
        className
      )}
      {...props}
    />
  );
}

/** Skeleton cho hàng ngang */
export function SkeletonRow({ className, columns = 3, ...props }: any) {
  return (
    <div className={cn("flex gap-2", className)} {...props}>
      {Array.from({ length: columns }).map((_, i) => (
        <Skeleton key={i} className="flex-1 h-6 rounded-sm" />
      ))}
    </div>
  );
}

/** Skeleton cho card */
export function SkeletonCard({ className, ...props }: any) {
  return (
    <div
      className={cn(
        "h-24 w-full rounded-md bg-[var(--surface)] animate-pulse",
        className
      )}
      {...props}
    />
  );
}