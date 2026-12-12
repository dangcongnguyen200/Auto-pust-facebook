"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await login(email, password);
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại");
      setLoading(false);
    }
  };

  return (
    <div className="surface-card p-8 w-full max-w-md">
      <h1 className="text-2xl font-bold text-[var(--text-1)] mb-1">
        Đăng nhập
      </h1>
      <p className="text-sm text-[var(--text-2)] mb-6">
        AMA Publishing Enterprise 3.0
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-[var(--text-2)] mb-1">
            Email
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full h-10 px-3 rounded-lg border border-[var(--border)] text-sm focus:border-[var(--primary-400)]"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-[var(--text-2)] mb-1">
            Mật khẩu
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full h-10 px-3 rounded-lg border border-[var(--border)] text-sm focus:border-[var(--primary-400)]"
          />
        </div>
        {error && <p className="text-sm text-[var(--danger-500)]">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full h-10 rounded-lg bg-[var(--primary-500)] text-white text-sm font-medium hover:bg-[var(--primary-600)] disabled:opacity-50"
        >
          {loading ? "Đang đăng nhập…" : "Đăng nhập"}
        </button>
      </form>
      <p className="mt-4 text-sm text-[var(--text-2)]">
        <Link
          href="/register"
          className="text-[var(--primary-600)] hover:underline"
        >
          Chưa có tài khoản? Đăng ký
        </Link>
      </p>
    </div>
  );
}
