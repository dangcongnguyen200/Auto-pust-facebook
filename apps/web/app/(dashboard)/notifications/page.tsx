"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import PageHeader from "@/components/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  resourceType: string | null;
  resourceId: string | null;
  read: boolean;
  createdAt: string;
}

interface NotificationPage {
  items: NotificationItem[];
  total: number;
  unreadCount: number;
  page: number;
  limit: number;
}

const TYPE_ICON: Record<string, string> = {
  CONTENT_GENERATED: "📝",
  PUBLISH_SUCCEEDED: "✅",
  PUBLISH_FAILED: "⛔",
  AUTOMATION: "⚡",
  APPROVAL: "🔔",
  SYSTEM: "📡",
};

const LIMIT = 20;

export default function NotificationsPage() {
  const [data, setData] = useState<NotificationPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get<NotificationPage>(
        `/notifications?page=${page}&limit=${LIMIT}${unreadOnly ? "&unreadOnly=true" : ""}`,
      );
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được thông báo");
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (id: string) => {
    try {
      await apiClient.post(`/notifications/${id}/read`, {});
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không đánh dấu được");
    }
  };

  const markAllRead = async () => {
    setBusy(true);
    try {
      await apiClient.post("/notifications/read-all", {});
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không đánh dấu được");
    } finally {
      setBusy(false);
    }
  };

  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Thông báo hệ thống: nội dung AI, xuất bản, automation, phê duyệt."
        actions={[
          {
            label: busy ? "Đang xử lý…" : "Đánh dấu tất cả đã đọc",
            onClick: markAllRead,
          },
        ]}
      />

      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 text-sm text-[var(--text-2)]">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => {
              setUnreadOnly(e.target.checked);
              setPage(1);
            }}
            className="accent-[var(--primary-500)]"
          />
          Chỉ hiện chưa đọc
        </label>
        {data && (
          <span className="text-xs text-[var(--text-3)]">
            {data.total} thông báo · {data.unreadCount} chưa đọc
          </span>
        )}
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full rounded-lg" />
      ) : error ? (
        <div className="surface-card p-6 text-sm text-[var(--error)]">
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="surface-card p-8 text-center">
          <p className="text-[var(--text-1)] font-medium">Không có thông báo</p>
          <p className="text-sm text-[var(--text-2)]">
            {unreadOnly
              ? "Bạn đã đọc hết thông báo."
              : "Hoạt động mới sẽ xuất hiện ở đây."}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((n) => (
            <div
              key={n.id}
              className={`surface-card p-4 flex items-start gap-3 ${
                n.read ? "opacity-70" : ""
              }`}
            >
              <span className="text-lg leading-none shrink-0">
                {TYPE_ICON[n.type] ?? "🔔"}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="font-medium text-[var(--text-1)] truncate">
                    {n.title}
                  </p>
                  {!n.read && (
                    <span
                      className="w-2 h-2 rounded-full bg-[var(--primary-500)] shrink-0"
                      aria-label="chưa đọc"
                    />
                  )}
                </div>
                <p className="text-sm text-[var(--text-2)]">{n.message}</p>
                <p className="text-xs text-[var(--text-3)] mt-1">
                  {new Date(n.createdAt).toLocaleString("vi-VN")}
                  {n.resourceType ? ` · ${n.resourceType}` : ""}
                </p>
              </div>
              {!n.read && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => markRead(n.id)}
                >
                  Đã đọc
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            ← Trước
          </Button>
          <span className="text-xs text-[var(--text-3)]">
            Trang {page}/{totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Sau →
          </Button>
        </div>
      )}
    </div>
  );
}
