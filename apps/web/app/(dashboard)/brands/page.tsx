"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/hooks/useAuth";

interface Brand {
  id: string;
  name: string;
  description?: string;
  website?: string;
  industry?: string;
  campaignCount?: number;
}

const BrandsPage = () => {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    name: "",
    industry: "",
    website: "",
    description: "",
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { user } = useAuth();

  const canManage = user?.role === "ADMIN" || user?.role === "OWNER";

  const load = async () => {
    try {
      setLoading(true);
      const data = await apiClient.get<Brand[]>("/brands");
      setBrands(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async () => {
    if (!form.name.trim()) return;
    try {
      setSaving(true);
      setFormError(null);
      await apiClient.post("/brands", {
        name: form.name.trim(),
        industry: form.industry.trim() || undefined,
        website: form.website.trim() || undefined,
        description: form.description.trim() || undefined,
      });
      setCreating(false);
      setForm({ name: "", industry: "", website: "", description: "" });
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Không tạo được brand");
    } finally {
      setSaving(false);
    }
  };

  const filtered = brands.filter((b) =>
    b.name.toLowerCase().includes(search.toLowerCase()),
  );

  if (loading) return <Skeleton className="h-64 w-full rounded-md" />;
  if (error)
    return <EmptyState title="Không tải được brands" description={error} />;

  return (
    <div className="space-y-6">
      <div className="rounded-lg border p-4">
        <input
          type="text"
          placeholder="Tìm kiếm..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
          aria-label="Tìm kiếm brand"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={brands.length === 0 ? "Chưa có brand nào" : "Không có kết quả"}
          description={
            brands.length === 0
              ? "Thêm brand để gắn vào campaign và nội dung."
              : undefined
          }
          actionText={
            brands.length === 0 && canManage ? "Tạo brand" : undefined
          }
          onAction={
            brands.length === 0 && canManage
              ? () => setCreating(true)
              : undefined
          }
        />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
          {filtered.map((b) => (
            <div
              key={b.id}
              className="rounded-lg border p-4 hover:bg-[var(--surface-2)]"
            >
              <h4 className="font-medium">{b.name}</h4>
              {b.description && (
                <p className="text-sm text-[var(--text-2)] line-clamp-2">
                  {b.description}
                </p>
              )}
              {b.website && (
                <a
                  href={b.website}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm underline text-[var(--primary)]"
                >
                  {b.website}
                </a>
              )}
              <p className="text-xs text-[var(--text-3)]">
                Ngành: {b.industry || "Chưa có"} • Campaigns:{" "}
                {b.campaignCount || 0}
              </p>
            </div>
          ))}
        </div>
      )}

      {canManage && (
        <Button
          onClick={() => setCreating(true)}
          className="mt-3"
          aria-label="Tạo brand mới"
        >
          + Tạo brand
        </Button>
      )}

      <Modal open={creating} onOpenChange={setCreating} title="Tạo brand">
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Tên brand *</span>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1"
            />
          </label>
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Ngành</span>
            <Input
              value={form.industry}
              onChange={(e) => setForm({ ...form, industry: e.target.value })}
              className="mt-1"
            />
          </label>
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Website</span>
            <Input
              value={form.website}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
              placeholder="https://"
              className="mt-1"
            />
          </label>
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Mô tả</span>
            <Input
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className="mt-1"
            />
          </label>
          {formError && (
            <p className="text-sm text-[var(--error)]">{formError}</p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Huỷ
            </Button>
            <Button
              onClick={handleCreate}
              disabled={saving || !form.name.trim()}
            >
              {saving ? "Đang lưu…" : "Tạo"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default BrandsPage;
