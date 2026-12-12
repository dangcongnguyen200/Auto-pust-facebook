import React, { useState } from "react";

/* ================= Badge ================= */
const BADGE_TONES: Record<string, string> = {
  neutral: "badge-neutral",
  success: "badge-success",
  warning: "badge-warning",
  danger: "badge-danger",
  primary: "badge-primary",
  info: "badge-info",
};

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: React.ReactNode;
  tone?: keyof typeof BADGE_TONES | string;
  className?: string;
}) {
  return (
    <span
      className={`badge ${BADGE_TONES[tone] ?? BADGE_TONES.neutral} ${className}`}
    >
      {children}
    </span>
  );
}

/* Map trạng thái phổ biến → tone */
const STATUS_TONE: Record<string, string> = {
  DRAFT: "neutral",
  GENERATING: "info",
  GENERATED: "primary",
  NEEDS_REVIEW: "warning",
  PENDING: "warning",
  PROCESSING: "info",
  RUNNING: "info",
  APPROVED: "primary",
  SCHEDULED: "info",
  PUBLISHING: "info",
  PUBLISHED: "success",
  PASSED: "success",
  COMPLETED: "success",
  ACTIVE: "success",
  CONNECTED: "success",
  FAILED: "danger",
  REJECTED: "danger",
  CANCELLED: "neutral",
  ARCHIVED: "neutral",
  SUSPENDED: "warning",
  COOLDOWN: "warning",
  DISCONNECTED: "neutral",
  ERROR: "danger",
};

export function StatusBadge({
  status,
  className = "",
}: { status: string; className?: string }) {
  const tone = STATUS_TONE[status] ?? "neutral";
  return (
    <Badge tone={tone as keyof typeof BADGE_TONES} className={className}>
      {status}
    </Badge>
  );
}

/* ================= StatCard ================= */
export function StatCard({
  icon,
  label,
  value,
  delta,
  variant = "default",
}: {
  icon?: React.ReactNode;
  label: string;
  value: React.ReactNode;
  delta?: string;
  variant?: "default" | "highlight" | "ai";
}) {
  const variantClass =
    variant === "highlight"
      ? "border border-[var(--primary-light)] bg-[var(--primary-soft)]"
      : variant === "ai"
      ? "border border-[var(--accent-soft)] bg-[var(--accent-soft)]"
      : "";

  return (
    <div className={`surface-card p-5 flex flex-col gap-2 ${variantClass}`}>
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-[var(--foreground-secondary)]">{label}</p>
        {icon && <span className={`text-lg ${variant === "ai" ? "text-[var(--accent)]" : "text-[var(--foreground-muted)]"}`}>{icon}</span>}
      </div>
      <p className={`text-3xl font-bold tracking-tight ${
        variant === "ai" ? "text-[var(--accent)]" : "text-[var(--foreground)]"
      }`}>{value}</p>
      {delta && (
        <span className={`text-xs font-medium ${
          variant === "highlight"
            ? "text-[var(--primary)]"
            : variant === "ai"
            ? "text-[var(--accent)]"
            : "text-[var(--foreground-muted)]"
        }`}>{delta}</span>
      )}
    </div>
  );
}

/* ================= EmptyState ================= */
export function EmptyState({
  icon = "📄",
  title,
  description,
  action,
  className = "",
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`empty-state ${className}`}>
      <div className="text-5xl animate-pulse mb-2">{icon}</div>
      <h3 className="text-lg font-semibold text-[var(--foreground)]">{title}</h3>
      {description && (
        <p className="text-sm text-[var(--foreground-muted)] max-w-sm">{description}</p>
      )}
      {action}
    </div>
  );
}

/* ================= Tabs ================= */
export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: { key: string; label: string }[];
  active: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="flex gap-1 border-b border-[var(--border)] mb-6 overflow-x-auto">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          onClick={() => onChange(t.key)}
          aria-selected={active === t.key}
          role="tab"
          className={`px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
            active === t.key
              ? "border-[var(--primary-500)] text-[var(--primary-600)]"
              : "border-transparent text-[var(--text-2)] hover:text-[var(--text-1)]"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* ================= ProgressBar ================= */
export function ProgressBar({
  value,
  max = 100,
}: {
  value: number;
  max?: number;
}) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="w-full h-2 rounded-full bg-[var(--surface-3)] overflow-hidden">
      <div
        className="h-full rounded-full bg-[var(--primary-500)] transition-all duration-300"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/* ================= MediaThumb — chống broken image ================= */
export function MediaThumb({
  src,
  alt,
  type = "IMAGE",
  className = "",
  onRetry,
}: {
  src?: string;
  alt?: string;
  type?: string;
  className?: string;
  onRetry?: () => void;
}) {
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const icon =
    type === "VIDEO" ? "🎬" : type === "AUDIO" ? "🎵" : type === "DOCUMENT" ? "📄" : "🖼️";

  if (!src || type === "AUDIO" || type === "DOCUMENT") {
    return (
      <div className={`grid place-items-center bg-[var(--surface-3)] ${className}`}>
        <span className="text-4xl">{icon}</span>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className={`grid place-items-center gap-2 bg-[var(--surface-3)] ${className}`}>
        <span className="text-3xl opacity-60">{icon}</span>
        <p className="text-xs text-[var(--text-3)]">Không tải được file</p>
        {onRetry && (
          <button
            onClick={() => {
              setState("loading");
              onRetry();
            }}
            className="px-3 h-7 rounded-lg border border-[var(--border)] text-xs hover:bg-[var(--surface-2)]"
          >
            ↻ Thử lại
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      {state === "loading" && <div className={`skeleton ${className}`} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt ?? ""}
        loading="lazy"
        onLoad={() => setState("ok")}
        onError={() => setState("error")}
        className={`${className} ${state === "loading" ? "hidden" : "object-cover"}`}
      />
    </>
  );
}

/* ================= ErrorState — có nút thử lại ================= */
export function ErrorState({
  title = "Có lỗi xảy ra",
  description,
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="surface-card p-12 flex flex-col items-center text-center gap-3">
      <div className="text-5xl">⚠️</div>
      <h3 className="text-lg font-semibold text-[var(--text-1)]">{title}</h3>
      {description && (
        <p className="text-sm text-[var(--text-2)] max-w-sm">{description}</p>
      )}
      {onRetry && (
        <button
          onClick={onRetry}
          className="btn-primary px-5 h-10 text-sm mt-1"
        >
          ↻ Thử lại
        </button>
      )}
    </div>
  );
}

/* ================= Skeleton ================= */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-[var(--surface-3)] ${className}`}
    />
  );
}

/* ================= Button ================= */
export function Button({
  children,
  variant = "primary",
  size = "md",
  disabled = false,
  loading = false,
  onClick,
  className = "",
  type = "button",
  href,
}: {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "ai";
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  loading?: boolean;
  onClick?: () => void;
  className?: string;
  type?: "button" | "submit" | "reset";
  href?: string;
}) {
  const sizeClass =
    size === "sm" ? "px-3.5 py-2 text-xs" :
    size === "lg" ? "px-6 py-3 text-base" :
    "px-5 py-2.5 text-sm";

  const variantClass =
    variant === "secondary" ? "btn-secondary" :
    variant === "ghost" ? "btn-ghost" :
    variant === "danger" ? "btn-danger" :
    variant === "ai" ? "btn-ai" :
    "btn-primary";

  const loadingContent = loading ? (
    <svg className="animate-spin -ml-1 mr-2 h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
  ) : null;

  const ButtonTag = href ? "a" : "button";

  return (
    <ButtonTag
      {...(href ? { href } : { type, onClick })}
      disabled={disabled || loading}
      className={`${variantClass} ${sizeClass} ${disabled ? "opacity-50 cursor-not-allowed" : ""} ${className}`}
      aria-busy={loading}
    >
      {loadingContent}
      {!loading && children}
    </ButtonTag>
  );
}

/* ================= Input ================= */
export function Input({
  label,
  error,
  helper,
  ...props
}: {
  label?: string;
  error?: string;
  helper?: string;
  className?: string;
  [key: string]: any;
}) {
  return (
    <div className="mb-4">
      {label && <label className="input-label">{label}</label>}
      <input
        {...props}
        className={`input-field ${error ? "input-error" : ""} ${props.className ?? ""}`}
      />
      {error && <p className="input-error-msg">{error}</p>}
      {helper && <p className="text-xs text-[var(--foreground-muted)] mt-1">{helper}</p>}
    </div>
  );
}

/* ================= Textarea ================= */
export function Textarea({
  label,
  error,
  helper,
  rows = 6,
  ...props
}: {
  label?: string;
  error?: string;
  helper?: string;
  rows?: number;
  className?: string;
  [key: string]: any;
}) {
  return (
    <div className="mb-4">
      {label && <label className="input-label">{label}</label>}
      <textarea
        {...props}
        rows={rows}
        className={`textarea-field ${error ? "input-error" : ""} ${props.className ?? ""}`}
      />
      {error && <p className="input-error-msg">{error}</p>}
      {helper && <p className="text-xs text-[var(--foreground-muted)] mt-1">{helper}</p>}
    </div>
  );
}

/* ================= Select ================= */
export function Select({
  label,
  options,
  value,
  onChange,
  error,
  helper,
  className = "",
}: {
  label?: string;
  options: { label: string; value: string }[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
  helper?: string;
  className?: string;
}) {
  return (
    <div className="mb-4">
      {label && <label className="input-label">{label}</label>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`select-field ${error ? "input-error" : ""} ${className}`}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <p className="input-error-msg">{error}</p>}
      {helper && <p className="text-xs text-[var(--foreground-muted)] mt-1">{helper}</p>}
    </div>
  );
}

/* ================= PageHeader ================= */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: Array<{
    label: string;
    href?: string;
    onClick?: () => void;
    variant?: "primary" | "secondary" | "ghost";
    className?: string;
  }>;
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8">
      <div>
        <h1 className="text-2xl font-bold text-[var(--foreground)] tracking-tight">{title}</h1>
        {description && <p className="text-sm text-[var(--foreground-muted)] mt-1">{description}</p>}
      </div>
      {actions && actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.map((action, i) => (
            <Button
              key={i}
              variant={action.variant ?? "secondary"}
              onClick={action.onClick}
              {...(action.href ? { href: action.href } : {})}
              className={action.className}
            >
              {action.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
