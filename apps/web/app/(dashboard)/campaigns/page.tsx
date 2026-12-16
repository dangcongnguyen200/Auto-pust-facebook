"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/hooks/useAuth";
import { ChevronRight } from "lucide-react";

interface Campaign {
  id: string;
  name: string;
  brand?: { id: string; name: string } | string | null;
  status?: string;
  objective?: string;
  startDate?: string;
  endDate?: string;
  budget?: number;
  channels?: string[];
}

const STATUS_MAP: Record<string, string> = {
  DRAFT: "Nháp",
  ACTIVE: "Hoạt động",
  PAUSED: "Tạm dừng",
  COMPLETED: "Hoàn thành",
  CANCELLED: "Đã hủy",
};

const STATUS_STYLE: Record<string, string> = {
  DRAFT: "bg-[var(--warning)]/15 text-[var(--warning)]",
  ACTIVE: "bg-[var(--primary)]/15 text-[var(--primary-600)]",
  PAUSED: "bg-[var(--surface-3)] text-[var(--text-2)]",
  COMPLETED: "bg-[var(--success)]/15 text-[var(--success)]",
  CANCELLED: "bg-[var(--error)]/15 text-[var(--error)]",
};

const CampaignsPage = () => {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [objective, setObjective] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const router = useRouter();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["campaigns"],
    queryFn: () => apiClient.get<Campaign[]>("/campaigns"),
  });

  const campaigns = Array.isArray(data) ? data : [];
  const filtered =
    statusFilter === "ALL"
      ? campaigns
      : campaigns.filter((c) => c.status === statusFilter);

  const canManage = user?.role === "ADMIN" || user?.role === "OWNER";

  const handleCreate = async () => {
    if (!name.trim()) return;
    try {
      setSaving(true);
      setError(null);
      const created = await apiClient.post<Campaign>("/campaigns", {
        name: name.trim(),
        objective: objective.trim() || undefined,
      });
      setCreating(false);
      setName("");
      setObjective("");
      await refetch();
      if (created?.id) router.push(`/campaigns/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tạo được campaign");
    } finally {
      setSaving(false);
    }
  };

  const openCampaign = (c: Campaign) => router.push(`/campaigns/${c.id}`);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 surface-card p-1">
          {["ALL", "DRAFT", "ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"].map(
            (s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 h-8 rounded-lg text-xs font-medium transition ${
                  statusFilter === s
                    ? "bg-[var(--primary-500)] text-white"
                    : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                }`}
              >
                {s === "ALL" ? "Tất cả" : STATUS_MAP[s]}
              </button>
            ),
          )}
        </div>
        {canManage ? (
          <Button onClick={() => setCreating(true)}>+ Tạo campaign</Button>
        ) : (
          <span className="text-xs text-[var(--text-3)]">
            Cần vai trò ADMIN/OWNER để tạo campaign
            {user?.role ? ` (vai trò hiện tại: ${user.role})` : " — chưa nhận được vai trò, hãy đăng nhập lại"}
          </span>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-80 w-full rounded-md" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Chưa có campaign nào"
          description="Tạo campaign để nhóm nội dung, brand và kênh xuất bản lại với nhau."
          actionText={canManage ? "Tạo campaign" : undefined}
          onAction={canManage ? () => setCreating(true) : undefined}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {filtered.map((c) => (
            <div
              key={c.id}
              role="button"
              tabIndex={0}
              onClick={() => openCampaign(c)}
              onKeyDown={(e) => {
                if (e.key === "Enter") openCampaign(c);
              }}
              className="rounded-lg border bg-[var(--surface)] p-4 hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-medium">{c.name}</h4>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-medium ${
                    STATUS_STYLE[c.status || "DRAFT"] ?? STATUS_STYLE.DRAFT
                  }`}
                >
                  {STATUS_MAP[c.status || "DRAFT"] ?? c.status}
                </span>
              </div>
              {c.brand && (
                <p className="text-xs text-[var(--text-3)]">
                  Brand: {typeof c.brand === "string" ? c.brand : c.brand.name}
                </p>
              )}
              {c.objective && (
                <p className="text-sm text-[var(--text-2)] mt-1 line-clamp-2">
                  {c.objective}
                </p>
              )}
              {c.startDate && c.endDate && (
                <p className="text-xs text-[var(--text-3)] mt-1">
                  {new Date(c.startDate).toLocaleDateString("vi-VN")} –{" "}
                  {new Date(c.endDate).toLocaleDateString("vi-VN")}
                </p>
              )}
              {typeof c.budget === "number" && (
                <p className="text-xs text-[var(--text-3)]">
                  Ngân sách: {c.budget.toLocaleString("vi-VN")}
                </p>
              )}
              <div className="mt-3 pt-3 border-t border-[var(--border)] flex justify-end">
                <ChevronRight className="w-4 h-4 text-[var(--text-3)]" />
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={creating} onOpenChange={setCreating} title="Tạo campaign">
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Tên campaign *</span>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Ra mắt sản phẩm mùa 12"
              className="mt-1"
            />
          </label>
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Mục tiêu</span>
            <Input
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="VD: Tăng 20% reach trên Facebook"
              className="mt-1"
            />
          </label>
          {error && <p className="text-sm text-[var(--error)]">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Huỷ
            </Button>
            <Button onClick={handleCreate} disabled={saving || !name.trim()}>
              {saving ? "Đang lưu…" : "Tạo"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default CampaignsPage;
