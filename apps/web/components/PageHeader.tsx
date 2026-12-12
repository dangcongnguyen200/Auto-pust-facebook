import React from "react";

export interface PageHeaderAction {
  label: string;
  onClick?: () => void;
  href?: string;
  variant?: "primary" | "secondary" | "ghost";
  icon?: React.ReactNode;
}

export default function PageHeader({
  title,
  description,
  actions = [],
}: {
  title: string;
  description?: string;
  actions?: PageHeaderAction[];
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--text-1)] tracking-tight">
          {title}
        </h1>
        {description && (
          <p className="text-sm text-[var(--text-2)] mt-1">{description}</p>
        )}
      </div>
      {actions.length > 0 && (
        <div className="flex items-center gap-2">
          {actions.map((a, i) => {
            const cls =
              a.variant === "primary"
                ? "bg-[var(--primary-500)] text-white hover:bg-[var(--primary-600)]"
                : a.variant === "ghost"
                  ? "text-[var(--text-2)] hover:bg-[var(--surface-3)]"
                  : "surface-card hover:bg-[var(--surface-3)] text-[var(--text-1)]";
            const inner = (
              <>
                {a.icon}
                <span>{a.label}</span>
              </>
            );
            const base = `inline-flex items-center gap-2 px-4 h-10 rounded-lg text-sm font-medium transition-colors ${cls}`;
            return a.href ? (
              <a key={i} href={a.href} className={base}>
                {inner}
              </a>
            ) : (
              <button
                key={i}
                onClick={a.onClick}
                className={base}
                type="button"
              >
                {inner}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
