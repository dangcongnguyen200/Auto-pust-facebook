"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import PageHeader from "@/components/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

interface KeyRow {
  id: string;
  provider: string;
  label: string | null;
  keyMasked: string;
  hasKey: boolean;
  model: string | null;
  baseUrl: string | null;
  status: string;
  priority: number;
  note: string | null;
  errorCount: number;
  lastError: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

interface AiStatus {
  mode: string;
  provider?: string;
  model?: string;
}

const PROVIDERS = ["openai", "anthropic", "google", "mock"] as const;

export default function ApiManagementPage() {
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<string>("openai");
  const [keyValue, setKeyValue] = useState("");
  const [label, setLabel] = useState("");
  const [model, setModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const [rows, ai] = await Promise.all([
        apiClient.get<KeyRow[]>("/api-keys"),
        apiClient
          .get<AiStatus>("/ai/status")
          .catch(() => null as AiStatus | null),
      ]);
      setKeys(Array.isArray(rows) ? rows : []);
      setStatus(ai);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được danh sách API Key");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetForm = () => {
    setProvider("openai");
    setKeyValue("");
    setLabel("");
    setModel("");
    setBaseUrl("");
  };

  const handleCreate = async () => {
    if (!keyValue.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      await apiClient.post("/api-keys", {
        provider,
        keyValue: keyValue.trim(),
        label: label.trim() || undefined,
        model: model.trim() || undefined,
        baseUrl: baseUrl.trim() || undefined,
      });
      setOpen(false);
      resetForm();
      setNotice("Đã thêm API Key mới.");
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Không thêm được API Key");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (id: string) => {
    setTestingId(id);
    setNotice(null);
    try {
      const res = await apiClient.post<{ ok: boolean; message?: string; latencyMs?: number }>(
        `/api-keys/${id}/test`,
        {},
      );
      setNotice(
        res.ok
          ? `Kết nối OK${typeof res.latencyMs === "number" ? ` (${res.latencyMs} ms)` : ""}${res.message ? ` — ${res.message}` : ""}`
          : `Kết nối lỗi: ${res.message ?? "không xác định"}`,
      );
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Test thất bại");
    } finally {
      setTestingId(null);
    }
  };

  const handleToggleStatus = async (row: KeyRow) => {
    const next = row.status === "ACTIVE" ? "DISABLED" : "ACTIVE";
    try {
      await apiClient.patch(`/api-keys/${row.id}`, { status: next });
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Không cập nhật được trạng thái");
    }
  };

  const handleDelete = async (row: KeyRow) => {
    if (!window.confirm(`Xoá API Key "${row.label ?? row.provider}"?`)) return;
    try {
      await apiClient.delete(`/api-keys/${row.id}`);
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Không xoá được API Key");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="API Management"
        description="Quản lý pool API Key của các nhà cung cấp AI (OpenAI, Anthropic, Google). Key được mã hoá server-side và chỉ hiển thị dạng mask."
        actions={[{ label: "+ Thêm API Key", variant: "primary", onClick: () => setOpen(true) }]}
      />

      {status && (
        <div className="surface-card p-4 flex flex-wrap items-center gap-3 text-sm">
          <span className="text-[var(--text-2)]">Chế độ AI hiện tại:</span>
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
              status.mode === "live"
                ? "bg-[var(--success)]/15 text-[var(--success)]"
                : "bg-[var(--warning-500)]/15 text-[var(--warning-500)]"
            }`}
          >
            {status.mode.toUpperCase()}
          </span>
          {status.provider && (
            <span className="text-[var(--text-3)] text-xs">
              provider: {status.provider}
              {status.model ? ` · model: ${status.model}` : ""}
            </span>
          )}
        </div>
      )}

      {notice && (
        <div className="surface-card p-3 text-sm text-[var(--text-1)] border-l-4 border-[var(--primary-500)]">
          {notice}
        </div>
      )}

      {loading ? (
        <Skeleton className="h-64 w-full rounded-lg" />
      ) : error ? (
        <div className="surface-card p-6 text-sm text-[var(--error)]">{error}</div>
      ) : keys.length === 0 ? (
        <div className="surface-card p-8 text-center">
          <p className="text-[var(--text-1)] font-medium mb-1">Chưa có API Key nào</p>
          <p className="text-sm text-[var(--text-2)] mb-4">
            Thêm API Key để AI sinh nội dung thực tế thay vì chế độ mock.
          </p>
          <Button onClick={() => setOpen(true)}>+ Thêm API Key</Button>
        </div>
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-[var(--text-3)] border-b border-[var(--border)]">
              <tr>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Nhãn</th>
                <th className="px-4 py-3">Key</th>
                <th className="px-4 py-3">Model</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Ưu tiên</th>
                <th className="px-4 py-3 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id} className="border-b border-[var(--border)] last:border-0">
                  <td className="px-4 py-3 font-medium capitalize">{k.provider}</td>
                  <td className="px-4 py-3 text-[var(--text-2)]">{k.label ?? "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--text-2)]">{k.keyMasked}</td>
                  <td className="px-4 py-3 text-xs text-[var(--text-3)]">{k.model ?? "mặc định"}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        k.status === "ACTIVE"
                          ? "bg-[var(--success)]/15 text-[var(--success)]"
                          : "bg-[var(--surface-3)] text-[var(--text-3)]"
                      }`}
                    >
                      {k.status}
                    </span>
                    {k.errorCount > 0 && (
                      <span className="ml-2 text-xs text-[var(--error)]">{k.errorCount} lỗi</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[var(--text-2)]">{k.priority}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleTest(k.id)}
                        disabled={testingId === k.id}
                      >
                        {testingId === k.id ? "Đang test…" : "Test"}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleToggleStatus(k)}>
                        {k.status === "ACTIVE" ? "Tắt" : "Bật"}
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => handleDelete(k)}>
                        Xoá
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onOpenChange={setOpen} title="Thêm API Key" hideFooter>
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Provider</span>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              {PROVIDERS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">API Key *</span>
            <Input
              type="password"
              value={keyValue}
              onChange={(e) => setKeyValue(e.target.value)}
              placeholder="sk-..."
              className="mt-1"
            />
          </label>
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Nhãn</span>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} className="mt-1" />
          </label>
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Model</span>
            <Input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="gpt-4o-mini"
              className="mt-1"
            />
          </label>
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Base URL (tuỳ chọn)</span>
            <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} className="mt-1" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button onClick={handleCreate} disabled={saving || !keyValue.trim()}>
              {saving ? "Đang lưu…" : "Lưu"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
