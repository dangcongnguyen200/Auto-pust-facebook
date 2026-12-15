"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { Pencil, Trash2, ChevronLeft } from "lucide-react";

interface Campaign {
  id: string;
  name: string;
  description?: string;
  brand?: { id: string; name: string } | null;
  status?: string;
  objective?: string;
  startDate?: string;
  endDate?: string;
  budget?: number;
  channels?: string[];
  contents?: { id: string; title?: string }[];
}

const STATUS_MAP: Record<string, string> = {
  DRAFT: "Nháp",
  ACTIVE: "Hoạt động",
  PAUSED: "Tạm dừng",
  COMPLETED: "Hoàn thành",
  CANCELLED: "Đã hủy",
};

const canManage = (role?: string) => role === "ADMIN" || role === "OWNER";

const CampaignDetailPage = ({ params }: { params: { id: string } }) => {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        const data = await apiClient.get<Campaign>(`/campaigns/${params.id}`);
        if (!cancelled) setCampaign(data);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Không tải được campaign",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  const handleDelete = async () => {
    if (!campaign) return;
    if (!window.confirm(`Xoá campaign "${campaign.name}"?`)) return;
    try {
      setDeleting(true);
      await apiClient.delete(`/campaigns/${campaign.id}`);
      router.push("/campaigns");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không xoá được campaign");
      setDeleting(false);
    }
  };

  if (loading) return <div className="h-64 w-full rounded-md">Đang tải...</div>;
  if (error && !campaign) {
    return (
      <div className="surface-card p-6 space-y-3">
        <p className="text-[var(--error)]">{error}</p>
        <Button variant="outline" onClick={() => router.push("/campaigns")}>
          ← Về danh sách campaign
        </Button>
      </div>
    );
  }
  if (!campaign) return <div>Không tìm thấy campaign</div>;

  const brandName =
    typeof campaign.brand === "string" ? campaign.brand : campaign.brand?.name;
  const items = campaign.contents ?? [];
  const allowEdit = canManage(user?.role);

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => router.push("/campaigns")}
        className="inline-flex items-center gap-1 text-sm text-[var(--text-2)] hover:text-[var(--text-1)]"
      >
        <ChevronLeft className="w-4 h-4" /> Danh sách campaign
      </button>

      <h2 className="text-2xl font-medium">{campaign.name}</h2>
      {campaign.description && (
        <p className="text-[var(--text-2)] mb-4 line-clamp-3">
          {campaign.description}
        </p>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <p className="text-sm text-[var(--text-2)]">Brand</p>
          <p className="font-medium">{brandName || "Chưa có"}</p>
        </div>
        <div>
          <p className="text-sm text-[var(--text-2)]">Trạng thái</p>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--primary)]/15 text-[var(--primary-600)] text-xs font-medium">
            {STATUS_MAP[campaign.status || "DRAFT"] ?? campaign.status}
          </span>
        </div>
      </div>

      {campaign.objective && (
        <p className="text-sm text-[var(--text-2)]">
          Mục tiêu: {campaign.objective}
        </p>
      )}
      {campaign.startDate && campaign.endDate && (
        <p className="text-sm text-[var(--text-3)]">
          {new Date(campaign.startDate).toLocaleDateString("vi-VN")} –{" "}
          {new Date(campaign.endDate).toLocaleDateString("vi-VN")}
        </p>
      )}
      {typeof campaign.budget === "number" && (
        <p className="text-sm">
          Ngân sách: {campaign.budget.toLocaleString("vi-VN")}
        </p>
      )}
      {Array.isArray(campaign.channels) && campaign.channels.length > 0 && (
        <p className="text-sm text-[var(--text-2)]">
          Kênh: {campaign.channels.join(", ")}
        </p>
      )}

      {/* Content section */}
      {items.length > 0 && (
        <div className="mt-6">
          <h3 className="font-medium mb-3">Nội dung ({items.length})</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {items.map((c) => (
              <div
                key={c.id}
                className="p-3 border rounded bg-[var(--surface-2)]"
              >
                <p className="text-sm line-clamp-2">
                  {c.title || "(không tiêu đề)"}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action buttons */}
      {allowEdit && (
        <div className="mt-6 flex gap-3">
          <Button
            variant="outline"
            onClick={() => router.push(`/campaigns/${campaign.id}/edit`)}
            aria-label="Chỉnh sửa campaign"
          >
            <Pencil className="w-4 h-4 mr-1" /> Sửa
          </Button>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={deleting}
            aria-label="Xóa campaign"
          >
            <Trash2 className="w-4 h-4 mr-1" /> {deleting ? "Đang xoá…" : "Xóa"}
          </Button>
        </div>
      )}
    </div>
  );
};

export default CampaignDetailPage;
