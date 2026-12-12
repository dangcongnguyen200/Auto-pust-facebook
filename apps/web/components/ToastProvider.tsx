"use client";

import React, { createContext, useCallback, useContext, useState } from "react";

type ToastTone = "success" | "error" | "info" | "warning";

interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

const TONE_CLS: Record<ToastTone, string> = {
  success: "border-[var(--success-500)]/40 bg-[var(--surface-3)] text-[var(--success-500)]",
  error: "border-[var(--danger-500)]/40 bg-[var(--surface-3)] text-[var(--danger-500)]",
  warning: "border-[var(--warning-500)]/40 bg-[var(--surface-3)] text-[var(--warning-500)]",
  info: "border-[var(--primary-500)]/40 bg-[var(--surface-3)] text-[var(--text-1)]",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, tone: ToastTone = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-10 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      >
        {items.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto glass-strong rounded-xl px-4 py-3 text-sm border shadow-lg flex items-center justify-between gap-3 ${TONE_CLS[item.tone]}`}
          >
            <span>{item.message}</span>
            <button
              type="button"
              onClick={() =>
                setItems((prev) => prev.filter((t) => t.id !== item.id))
              }
              className="text-xs opacity-60 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
