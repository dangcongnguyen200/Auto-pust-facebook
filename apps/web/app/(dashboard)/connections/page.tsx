"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import { EmptyState, Skeleton, StatusBadge } from "@/components/ui";
import { useToast } from "@/components/ToastProvider";
import {
  useChannels,
  useDeleteChannel,
  useTestChannel,
} from "@/hooks/useMedia";
import { apiClient } from "@/lib/api-client";
import { useQueryClient } from "@tanstack/react-query";

interface ChannelWithConfig {
  id: string;
  name: string;
  type: string;
  status: string;
  lastTestAt?: string | null;
  config?: {
    pageId?: string | null;
    pageName?: string | null;
    hasAccessToken?: boolean;
    accessTokenMasked?: string | null;
  };
}

export default function ConnectionsPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useChannels();
  const testChannel = useTestChannel();
  const deleteChannel = useDeleteChannel();

  const [name, setName] = useState("");
  const [type, setType] = useState("facebook");
  const [pageId, setPageId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [saving, setSaving] = useState(false);

  const items = (data ?? []) as ChannelWithConfig[];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (type === "facebook" && (!pageId.trim() || !accessToken.trim())) {
      toast("Kênh Facebook cần Page ID và Page Access Token", "warning");
      return;
    }
    setSaving(true);
    try {
      await apiClient.post("/publishing/channels", {
        name: name.trim(),
        type,
        config:
          type === "facebook"
            ? { pageId: pageId.trim(), accessToken: accessToken.trim() }
            : {},
      });
      toast("Đã thêm kênh kết nối", "success");
      setName("");
      setPageId("");
      setAccessToken("");
      qc.invalidateQueries({ queryKey: ["publishing", "channels"] });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Thêm kênh thất bại", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (id: string) => {
    try {
      const res = await testChannel.mutateAsync(id);
      toast(res.message, res.success ? "success" : "error");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Test thất bại", "error");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Connections"
        description="Quản lý kết nối Facebook Page & các kênh xuất bản (Token được mã hóa AES-256-GCM tại máy chủ)"
      />

      {/* Add Channel Form */}
      <form onSubmit={handleCreate} className="surface-card p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[var(--text-1)]">
          Kết nối kênh mới
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên kênh (VD: Fanpage Chính)"
            className="h-10 px-3 rounded-xl border border-[var(--border)] text-sm"
            required
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[var(--border)] text-sm"
          >
            <option value="facebook">Facebook Page (Meta Graph API)</option>
            <option value="mock">Mock Channel (Thử nghiệm)</option>
          </select>
          {type === "facebook" && (
            <>
              <input autoComplete="off"
                value={pageId}
                onChange={(e) => setPageId(e.target.value)}
                placeholder="Facebook Page ID"
                className="h-10 px-3 rounded-xl border border-[var(--border)] text-sm"
              />
              <input autoComplete="off"
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder="Page Access Token"
                className="h-10 px-3 rounded-xl border border-[var(--border)] text-sm"
              />
            </>
          )}
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="btn-primary px-5 h-10 text-sm"
          >
            {saving ? "Đang lưu…" : "+ Thêm kết nối"}
          </button>
        </div>
      </form>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon="🔌"
          title="Chưa kết nối kênh nào"
          description="Thêm Facebook Page với Page ID và Page Access Token để bắt đầu xuất bản."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((c) => (
            <div key={c.id} className="surface-card p-5 space-y-3 lift">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--text-1)] truncate">
                    {c.name}
                  </p>
                  <p className="text-xs text-[var(--text-3)] uppercase tracking-wider mt-0.5">
                    {c.type}
                    {c.config?.pageId ? ` · Page ID: ${c.config.pageId}` : ""}
                  </p>
                </div>
                <StatusBadge status={c.status} />
              </div>

              {c.config?.hasAccessToken && (
                <p className="text-xs text-[var(--text-2)] font-mono">
                  Token: {c.config.accessTokenMasked}
                </p>
              )}
              {c.lastTestAt && (
                <p className="text-[11px] text-[var(--text-3)]">
                  Kiểm tra gần nhất:{" "}
                  {new Date(c.lastTestAt).toLocaleString("vi-VN")}
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleTest(c.id)}
                  disabled={testChannel.isPending}
                  className="flex-1 h-9 rounded-xl border border-[var(--border)] text-xs font-medium hover:bg-[var(--surface-3)] transition"
                >
                  🔍 Kiểm tra kết nối
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Xóa kết nối "${c.name}"?`)) {
                      deleteChannel.mutate(c.id, {
                        onSuccess: () => toast("Đã xóa kết nối", "info"),
                      });
                    }
                  }}
                  className="px-3 h-9 rounded-xl text-xs text-[var(--danger-500)] border border-[var(--border)] hover:bg-[var(--danger-500)]/10 transition"
                >
                  Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
