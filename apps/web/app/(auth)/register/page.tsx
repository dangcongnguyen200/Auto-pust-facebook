"use client";

import { useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api-client";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await apiClient.post("/auth/register", {
        email,
        password,
        organizationName: orgName || "AMA Organization",
      });
      setPending(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng ký thất bại");
    } finally {
      setLoading(false);
    }
  };

  if (pending) {
    return (
      <div className="surface-card p-8 w-full max-w-md text-center">
        <div className="text-5xl mb-4">⏳</div>
        <h1 className="text-2xl font-bold text-[var(--text-1)] mb-2">
          Đăng ký thành công!
        </h1>
        <p className="text-sm text-[var(--text-2)] mb-1">
          Tài khoản <b className="text-[var(--text-1)]">{email}</b> đang ở trạng
          thái{" "}
          <span className="px-2 py-0.5 rounded-full bg-[var(--warning-500)]/20 text-[var(--warning-500)] text-xs font-semibold">
            PENDING
          </span>
        </p>
        <p className="text-sm text-[var(--text-2)] mb-6">
          Vui lòng chờ quản trị viên duyệt. Bạn sẽ nhận được email thông báo khi
          tài khoản được kích hoạt.
        </p>
        <Link
          href="/login"
          className="btn-primary inline-flex items-center justify-center h-10 px-6 text-sm"
        >
          ← Về trang đăng nhập
        </Link>
      </div>
    );
  }

  return (
    <div className="surface-card p-8 w-full max-w-md">
      <h1 className="text-2xl font-bold text-[var(--text-1)] mb-1">Đăng ký</h1>
      <p className="text-sm text-[var(--text-2)] mb-6">
        Tạo tổ chức và tài khoản OWNER của bạn. Tài khoản cần Admin duyệt trước
        khi sử dụng.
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
            className="w-full h-10 px-3 rounded-xl border border-[var(--border)] text-sm"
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
            minLength={8}
            className="w-full h-10 px-3 rounded-xl border border-[var(--border)] text-sm"
          />
          <p className="text-xs text-[var(--text-3)] mt-1">Ít nhất 8 ký tự</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-[var(--text-2)] mb-1">
            Tên tổ chức
          </label>
          <input
            type="text"
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            placeholder="AMA Organization"
            className="w-full h-10 px-3 rounded-xl border border-[var(--border)] text-sm"
          />
        </div>
        {error && <p className="text-sm text-[var(--danger-500)]">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full h-10 text-sm"
        >
          {loading ? "Đang đăng ký…" : "Đăng ký"}
        </button>
      </form>
      <p className="mt-4 text-sm text-[var(--text-2)]">
        <Link
          href="/login"
          className="text-[var(--primary-500)] hover:underline"
        >
          Đã có tài khoản? Đăng nhập
        </Link>
      </p>
    </div>
  );
}
