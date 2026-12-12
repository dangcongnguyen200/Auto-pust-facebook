import React from "react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 bg-[var(--surface-2)]">
      <div className="flex items-center gap-2">
        <span className="w-10 h-10 rounded-xl bg-[var(--primary-500)] text-white grid place-items-center font-bold text-lg">
          A
        </span>
        <h1 className="text-2xl font-bold text-[var(--text-1)]">
          AMA Publishing
        </h1>
      </div>
      <p className="text-sm text-[var(--text-2)]">
        Enterprise 3.0 — Đăng nhập để tiếp tục
      </p>
      {children}
    </div>
  );
}
