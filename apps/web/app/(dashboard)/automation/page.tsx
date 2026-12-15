"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import PageHeader from "@/components/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

interface AutomationRule {
  id: string;
  name: string;
  description: string | null;
  triggerType: string;
  triggerConfig: unknown;
  conditions: unknown;
  actions: { type: string; config?: Record<string, unknown> }[] | unknown;
  enabled: boolean;
  runCount: number;
  lastRunAt: string | null;
  createdAt: string;
  _count?: { executions: number };
}

interface AutomationExecution {
  id: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
  error: string | null;
  rule?: { id: string; name: string; triggerType: string };
}

const TRIGGERS = [
  { value: "MANUAL", label: "Thủ công (bấm chạy)" },
  { value: "SCHEDULE", label: "Theo lịch" },
  { value: "CONTENT_CREATED", label: "Khi có nội dung mới" },
  { value: "CONTENT_APPROVED", label: "Khi nội dung được duyệt" },
];

const ACTIONS = [
  { value: "GENERATE_CONTENT", label: "Sinh nội dung AI" },
  { value: "GENERATE_IMAGE", label: "Sinh ảnh AI" },
  { value: "QUALITY_CHECK", label: "Kiểm tra chất lượng" },
  { value: "PUBLISH", label: "Xuất bản" },
];

const STATUS_STYLE: Record<string, string> = {
  COMPLETED: "bg-[var(--success)]/15 text-[var(--success)]",
  RUNNING: "bg-[var(--primary)]/15 text-[var(--primary-600)]",
  QUEUED: "bg-[var(--warning)]/15 text-[var(--warning)]",
  FAILED: "bg-[var(--error)]/15 text-[var(--error)]",
  SKIPPED: "bg-[var(--surface-3)] text-[var(--text-3)]",
};

export default function AutomationPage() {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [executions, setExecutions] = useState<AutomationExecution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    triggerType: "MANUAL",
    actionType: "GENERATE_CONTENT",
    prompt: "",
    topic: "",
  });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [r, e] = await Promise.all([
        apiClient.get<AutomationRule[]>("/automation/rules"),
        apiClient
          .get<AutomationExecution[]>("/automation/executions?limit=20")
          .catch(() => [] as AutomationExecution[]),
      ]);
      setRules(Array.isArray(r) ? r : []);
      setExecutions(Array.isArray(e) ? e : []);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không tải được automation",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (rule: AutomationRule) => {
    setBusyId(rule.id);
    setNotice(null);
    try {
      const res = await apiClient.post<{ status?: string; error?: string }>(
        `/automation/rules/${rule.id}/run`,
        {},
      );
      setNotice(
        `Đã chạy "${rule.name}" — kết quả: ${res?.status ?? "OK"}${res?.error ? ` (${res.error})` : ""}`,
      );
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Chạy rule thất bại");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = async (rule: AutomationRule) => {
    setBusyId(rule.id);
    try {
      await apiClient.patch(`/automation/rules/${rule.id}/toggle`, {
        enabled: !rule.enabled,
      });
      await load();
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : "Không đổi trạng thái được",
      );
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (rule: AutomationRule) => {
    if (!window.confirm(`Xoá automation "${rule.name}"?`)) return;
    setBusyId(rule.id);
    try {
      await apiClient.delete(`/automation/rules/${rule.id}`);
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Không xoá được");
    } finally {
      setBusyId(null);
    }
  };

  const create = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    setFormError(null);
    try {
      const actionConfig: Record<string, unknown> = {};
      if (form.prompt.trim()) actionConfig.prompt = form.prompt.trim();
      if (form.topic.trim()) actionConfig.topic = form.topic.trim();
      await apiClient.post("/automation/rules", {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        triggerType: form.triggerType,
        triggerConfig: {},
        conditions: {},
        actions: [{ type: form.actionType, config: actionConfig }],
      });
      setOpen(false);
      setForm({
        name: "",
        description: "",
        triggerType: "MANUAL",
        actionType: "GENERATE_CONTENT",
        prompt: "",
        topic: "",
      });
      await load();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Không tạo được automation",
      );
    } finally {
      setSaving(false);
    }
  };

  const actionList = (r: AutomationRule) =>
    Array.isArray(r.actions) ? (r.actions as { type: string }[]) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Automation"
        description="Workflow tự động: sinh nội dung, tạo ảnh, kiểm duyệt chất lượng và xuất bản theo điều kiện."
        actions={[
          {
            label: "+ Tạo automation",
            variant: "primary",
            onClick: () => setOpen(true),
          },
        ]}
      />

      {notice && (
        <div className="surface-card p-3 text-sm border-l-4 border-[var(--primary-500)]">
          {notice}
        </div>
      )}

      {loading ? (
        <Skeleton className="h-64 w-full rounded-lg" />
      ) : error ? (
        <div className="surface-card p-6 text-sm text-[var(--error)]">
          {error}
        </div>
      ) : rules.length === 0 ? (
        <div className="surface-card p-8 text-center">
          <p className="text-[var(--text-1)] font-medium mb-1">
            Chưa có automation nào
          </p>
          <p className="text-sm text-[var(--text-2)] mb-4">
            Tạo một rule để tự động sinh nội dung & xuất bản theo lịch.
          </p>
          <Button onClick={() => setOpen(true)}>+ Tạo automation</Button>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rules.map((r) => (
            <div key={r.id} className="surface-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-[var(--text-1)] truncate">
                    {r.name}
                  </h3>
                  {r.description && (
                    <p className="text-xs text-[var(--text-2)] line-clamp-2">
                      {r.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => toggle(r)}
                  disabled={busyId === r.id}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold ${
                    r.enabled
                      ? "bg-[var(--success)]/15 text-[var(--success)]"
                      : "bg-[var(--surface-3)] text-[var(--text-3)]"
                  }`}
                  aria-label={r.enabled ? "Tắt automation" : "Bật automation"}
                >
                  {r.enabled ? "Bật" : "Tắt"}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded-full bg-[var(--surface-3)] text-[var(--text-2)]">
                  ⚡ {r.triggerType}
                </span>
                {actionList(r).map((a, i) => (
                  <span
                    key={`${a.type}-${i}`}
                    className="px-2 py-0.5 rounded-full bg-[var(--primary)]/10 text-[var(--primary-600)]"
                  >
                    → {a.type}
                  </span>
                ))}
              </div>

              <p className="text-xs text-[var(--text-3)]">
                Đã chạy {r.runCount} lần
                {r._count ? ` · ${r._count.executions} execution` : ""}
                {r.lastRunAt
                  ? ` · lần cuối ${new Date(r.lastRunAt).toLocaleString("vi-VN")}`
                  : ""}
              </p>

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  size="sm"
                  onClick={() => run(r)}
                  disabled={busyId === r.id || !r.enabled}
                >
                  {busyId === r.id ? "Đang chạy…" : "Chạy ngay"}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => remove(r)}
                  disabled={busyId === r.id}
                >
                  Xoá
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="surface-card p-5">
        <h2 className="font-semibold text-[var(--text-1)] mb-3">
          Lịch sử thực thi
        </h2>
        {executions.length === 0 ? (
          <p className="text-sm text-[var(--text-3)]">Chưa có execution nào.</p>
        ) : (
          <div className="space-y-2">
            {executions.map((x) => (
              <div
                key={x.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[var(--surface-3)] text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-1)] truncate">
                    {x.rule?.name ?? "Rule đã xoá"}
                  </p>
                  <p className="text-xs text-[var(--text-3)]">
                    {new Date(x.startedAt).toLocaleString("vi-VN")}
                    {x.error ? ` · ${x.error}` : ""}
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                    STATUS_STYLE[x.status] ?? STATUS_STYLE.SKIPPED
                  }`}
                >
                  {x.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={open} onOpenChange={setOpen} title="Tạo automation">
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Tên *</span>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="VD: Auto post mỗi sáng"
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
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="text-[var(--text-2)]">Trigger</span>
              <select
                value={form.triggerType}
                onChange={(e) =>
                  setForm({ ...form, triggerType: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
              >
                {TRIGGERS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-[var(--text-2)]">Hành động</span>
              <select
                value={form.actionType}
                onChange={(e) =>
                  setForm({ ...form, actionType: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
              >
                {ACTIONS.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">
              Chủ đề (dùng cho sinh nội dung)
            </span>
            <Input
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              className="mt-1"
            />
          </label>
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Prompt tuỳ chỉnh</span>
            <Input
              value={form.prompt}
              onChange={(e) => setForm({ ...form, prompt: e.target.value })}
              placeholder="VD: Viết bài Facebook ngắn, nhiều emoji…"
              className="mt-1"
            />
          </label>
          {formError && (
            <p className="text-sm text-[var(--error)]">{formError}</p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button onClick={create} disabled={saving || !form.name.trim()}>
              {saving ? "Đang lưu…" : "Tạo"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
