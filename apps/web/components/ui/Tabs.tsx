import React from "react";
import { cn } from "@/lib/utils";

interface TabsProps {
  value: string;
  onValueChange: (value: string) => void;
  defaultValue?: string;
  className?: string;
  variant?: "default" | "underline";
  children?: React.ReactNode;
}

/** Tabs component với dark mode support */
export function Tabs({ value, onValueChange, defaultValue = "1", className, variant = "default", children, ...props }: TabsProps) {
  return (
    <div
      className={cn(
        "w-full border rounded-md",
        className
      )}
    >
      {/* Tabs triggers */}
      <div className="flex rounded-md" role="tablist">
        {/* This is a simplified tabs implementation */
        /* In a full implementation, you'd map over tab labels */}
      </div>
      
      {/* Tab content */}
      <div className="p-4">
        {children}
      </div>
    </div>
  );
}

/** Tab trigger */
export function TabTrigger({ value, onValueChange, children, className, ...props }: any) {
  return (
    <button
      role="tab"
      className={cn(
        "flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors data-[state=active]:bg-[var(--primary)] data-[state=active]:text-white data-[state=active]:shadow-sm",
        className
      )}
      onClick={() => onValueChange(value)}
      {...props}
    >
      {children}
    </button>
  );
}

/** Tab content */
export function TabContent({ children, className, ...props }: any) {
  return (
    <div className={cn("pt-4", className)} {...props}>
      {children}
    </div>
  );
}