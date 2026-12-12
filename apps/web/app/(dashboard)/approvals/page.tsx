"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import { EmptyState, Skeleton, StatusBadge } from "@/components/ui";
import {
  usePendingUsers,
  useApproveUser,
  useRejectUser,
  type PendingUser,
} from "@/hooks/useAuth";
import { useAuth } from "@/hooks/useAuth";

export default function ApprovalsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "OWNER" || user?.role === "ADMIN";
  const { data, isLoading } = usePendingUsers();
  const approve = useApproveUser();
  const reject = useRejectUser();
  const [rejectReason, setRejectReason] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!isAdmin) {
    return (
      <div>
        <PageHeader title="Phê duyệt tài khoản" />
        <EmptyState
          icon="🔒"
          title="Không có quyền truy cập"
          description="Chỉ OWNER hoặc ADMIN mới xem được trang này"
        />
      </div>
    );
  }

  const items = data ?? [];
  const selected: PendingUser | undefined =
    items.find((u) => u.id === selectedId) ?? items[0];

  return (
    <div>
      <PageHeader
        title="Phê duyệt tài khoản"
        description={`${items.length} tài khoản đang chờ duyệt — duyệt/từ chối sẽ gửi email thông báo`}
      />

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <Skeleton className="h-72 lg:col-span-2" />
          <Skeleton className="h-72 lg:col-span-3" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon="✅"
          title="Không có tài khoản chờ duyệt"
          description="Tất cả tài khoản đã được xử lý"
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* MASTER: list */}
          <div className="lg:col-span-2 space-y-2">
            {items.map((u) => (
              <button
                key={u.id}
                onClick={() => {
                  setSelectedId(u.id);
                  setRejectReason("");
                }}
                className={`w-full text-left surface-card p-4 transition border ${
                  selected?.id === u.id
                    ? "border-[var(--primary-500)] ring-1 ring-[var(--primary-500)]/40"
                    : "border-transparent hover:border-[var(--border)]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-full bg-[var(--primary-500)]/20 text-[var(--primary-600)] grid place-items-center text-sm font-bold shrink-0">
                    {u.email[0].toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--text-1)] truncate">
                      {u.email}
                    </p>
                    <p className="text-xs text-[var(--text-2)] truncate">
                      {u.organization?.name}
                    </p>
                  </div>
                  <StatusBadge status="PENDING" />
                </div>
              </button>
            ))}
          </div>

          {/* DETAIL: preview + actions */}
          {selected && (
            <div className="lg:col-span-3 surface-card p-6 space-y-5">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xl font-bold text-[var(--text-1)]">
                    {selected.email}
                  </span>
                  <StatusBadge status={selected.status} />
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <InfoBox
                    label="Tổ chức"
                    value={selected.organization?.name ?? "—"}
                  />
                  <InfoBox label="Vai trò yêu cầu" value={selected.role} />
                  <InfoBox
                    label="Ngày đăng ký"
                    value={new Date(selected.createdAt).toLocaleString("vi-VN")}
                  />
                  <InfoBox
                    label="User ID"
                    value={selected.id.slice(0, 13) + "…"}
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[var(--surface-3)] p-4 text-sm text-[var(--text-2)]">
                <p className="font-medium text-[var(--text-1)] mb-1">
                  Khi bạn phê duyệt:
                </p>
                <ul className="list-disc list-inside space-y-0.5 text-xs">
                  <li>
                    Tài khoản chuyển sang ACTIVE, user có thể đăng nhập ngay
                  </li>
                  <li>
                    Hệ thống gửi email thông báo "Tài khoản đã được duyệt"
                  </li>
                </ul>
                <p className="font-medium text-[var(--text-1)] mt-3 mb-1">
                  Khi bạn từ chối:
                </p>
                <ul className="list-disc list-inside space-y-0.5 text-xs">
                  <li>Tài khoản chuyển sang REJECTED, không thể đăng nhập</li>
                  <li>Email thông báo kèm lý do (nếu nhập bên dưới)</li>
                </ul>
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--text-2)] mb-1">
                  Lý do từ chối (tuỳ chọn — đính kèm trong email)
                </label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  rows={2}
                  placeholder="Ví dụ: Email công ty không hợp lệ…"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border)] text-sm resize-none"
                />
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => approve.mutate(selected.id)}
                  disabled={approve.isPending}
                  className="flex-1 h-11 rounded-xl font-medium text-white bg-[var(--success-500)]/80 hover:bg-[var(--success-500)] transition"
                >
                  {approve.isPending ? "Đang duyệt…" : "✅ Phê duyệt tài khoản"}
                </button>
                <button
                  onClick={() =>
                    reject.mutate({ id: selected.id, reason: rejectReason })
                  }
                  disabled={reject.isPending}
                  className="flex-1 h-11 rounded-xl font-medium text-white bg-[var(--danger-500)]/80 hover:bg-[var(--danger-500)] transition"
                >
                  {reject.isPending ? "Đang xử lý…" : "❌ Từ chối"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function InfoBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[var(--surface-3)] p-3">
      <p className="text-xs text-[var(--text-3)]">{label}</p>
      <p
        className="text-sm font-medium text-[var(--text-1)] truncate"
        title={value}
      >
        {value}
      </p>
    </div>
  );
}
