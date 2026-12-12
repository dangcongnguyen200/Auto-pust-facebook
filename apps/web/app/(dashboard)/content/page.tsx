"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useContentList,
  useDeleteContent,
  useUpdateContent,
} from "@/hooks/useContent";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import PageHeader from "@/components/PageHeader";
import { StatusBadge, EmptyState, Skeleton } from "@/components/ui";
import { useQueryClient } from "@tanstack/react-query";

const STATUSES = [
  "",
  "DRAFT",
  "GENERATING",
  "GENERATED",
  "NEEDS_REVIEW",
  "APPROVED",
  "SCHEDULED",
  "PUBLISHED",
  "FAILED",
  "REJECTED",
];

export default function ContentListPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useContentList({
    page,
    limit: 20,
    status,
    search,
  });
  const deleteContent = useDeleteContent();
  const updateContent = useUpdateContent();

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const bulkSubmitQuality = async () => {
    setBusy(true);
    try {
      for (const id of Array.from(selected)) {
        await apiClient.post("/quality/checks", { contentId: id });
        await updateContent.mutateAsync({ id, status: "NEEDS_REVIEW" });
      }
      toast(`Đã gửi kiểm duyệt ${selected.size} bài viết`, "success");
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ["content"] });
      qc.invalidateQueries({ queryKey: ["quality"] });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Gửi duyệt thất bại", "error");
    } finally {
      setBusy(false);
    }
  };

  const bulkDuplicate = async () => {
    setBusy(true);
    try {
      for (const id of Array.from(selected)) {
        await apiClient.post(`/content/${id}/duplicate`, {});
      }
      toast(`Đã nhân bản ${selected.size} bài viết`, "success");
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ["content"] });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Nhân bản thất bại", "error");
    } finally {
      setBusy(false);
    }
  };

  const bulkDelete = async () => {
    if (!confirm(`Xác nhận xóa ${selected.size} bài viết đã chọn?`)) return;
    setBusy(true);
    try {
      for (const id of Array.from(selected)) {
        await deleteContent.mutateAsync(id);
      }
      toast(`Đã xóa ${selected.size} bài viết`, "success");
      setSelected(new Set());
    } catch (err) {
      toast(err instanceof Error ? err.message : "Xóa thất bại", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Content Studio"
        description="Quản lý, tạo và kiểm soát toàn bộ bài viết"
        actions={[
          { label: "Tạo mới", href: "/content/new", variant: "primary" },
        ]}
      />

      {/* FILTER BAR */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <input
          type="search"
          placeholder="Tìm kiếm theo tiêu đề…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="h-10 px-3 rounded-lg border border-[var(--border)] text-sm flex-1 min-w-48"
        />
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          aria-label="Lọc theo trạng thái"
          className="h-10 px-3 rounded-lg border border-[var(--border)] text-sm"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s === "" ? "Tất cả trạng thái" : s}
            </option>
          ))}
        </select>
      </div>

      {/* BULK ACTION BAR */}
      {selected.size > 0 && (
        <div className="surface-card mb-4 px-4 h-12 flex items-center gap-2 text-sm sticky top-20 z-20 glass-strong">
          <span className="font-medium text-[var(--text-1)]">
            Đã chọn {selected.size}
          </span>
          <span className="w-px h-6 bg-[var(--border)]" />
          <button
            type="button"
            disabled={busy}
            onClick={bulkSubmitQuality}
            className="px-3 h-8 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-3)] disabled:opacity-50"
          >
            📤 Gửi duyệt
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => router.push("/publishing")}
            className="px-3 h-8 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-3)] disabled:opacity-50"
          >
            📅 Sang Publishing
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={bulkDuplicate}
            className="px-3 h-8 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-3)] disabled:opacity-50"
          >
            📄 Nhân bản
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={bulkDelete}
            className="px-3 h-8 rounded-lg bg-[oklch(0.60_0.22_25/0.12)] text-[var(--danger-500)] font-medium disabled:opacity-50"
          >
            🗑 Xóa
          </button>
          <div className="flex-1" />
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="text-xs text-[var(--text-3)] hover:text-[var(--text-1)]"
          >
            Bỏ chọn tất cả
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-64" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon="📄"
          title="Chưa có bài viết nào"
          description="Tạo bài viết đầu tiên để bắt đầu"
          action={
            <Link
              href="/content/new"
              className="mt-2 inline-flex items-center px-4 h-10 rounded-lg bg-[var(--primary-500)] text-white text-sm font-medium hover:bg-[var(--primary-600)]"
            >
              + Tạo bài viết
            </Link>
          }
        />
      ) : (
        <>
          <div className="surface-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-[var(--text-3)]">
                  <th className="py-3 px-4 w-8"></th>
                  <th className="py-3 px-4 font-medium">Title</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Versions</th>
                  <th className="py-3 px-4 font-medium">Media</th>
                  <th className="py-3 px-4 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-[var(--border)] hover:bg-[var(--surface-2)]"
                  >
                    <td className="py-2 px-4">
                      <input
                        type="checkbox"
                        checked={selected.has(item.id)}
                        onChange={() => toggle(item.id)}
                        aria-label={`Chọn ${item.title ?? ""}`}
                      />
                    </td>
                    <td className="py-2 px-4">
                      <Link
                        href={`/content/${item.id}`}
                        className="text-[var(--primary-600)] hover:underline font-medium"
                      >
                        {item.title || "(Chưa có tiêu đề)"}
                      </Link>
                    </td>
                    <td className="py-2 px-4">
                      <StatusBadge status={item.status ?? "DRAFT"} />
                    </td>
                    <td className="py-2 px-4">
                      <Link
                        href={`/content/${item.id}`}
                        className="inline-flex items-center gap-1 px-2 h-6 rounded-full bg-[var(--primary-500)]/15 text-[var(--primary-600)] text-xs font-semibold hover:bg-[var(--primary-500)]/25"
                      >
                        📚 {item._count?.versions ?? 0}
                      </Link>
                    </td>
                    <td className="py-2 px-4">
                      {(item._count?.mediaUsages ?? 0) > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 h-6 rounded-full bg-[var(--success-500)]/15 text-[var(--success-500)] text-xs font-semibold">
                          🖼 {item._count?.mediaUsages}
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--text-3)]">—</span>
                      )}
                    </td>
                    <td className="py-2 px-4 text-[var(--text-2)]">
                      {item.createdAt
                        ? new Date(item.createdAt).toLocaleDateString("vi-VN")
                        : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between mt-4 text-sm text-[var(--text-2)]">
            <span>
              Hiển thị {(page - 1) * 20 + 1}-{Math.min(page * 20, total)} của{" "}
              {total}
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 h-9 rounded-lg surface-card disabled:opacity-40"
              >
                ‹
              </button>
              <span className="px-3 h-9 grid place-items-center">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-3 h-9 rounded-lg surface-card disabled:opacity-40"
              >
                ›
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
