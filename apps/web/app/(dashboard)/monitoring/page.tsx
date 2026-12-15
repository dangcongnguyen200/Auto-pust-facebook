"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import PageHeader from "@/components/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";

const MONITORING_INTERVAL = 30_000;

interface QueueStat {
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
}

interface HealthPayload {
  status: string;
  timestamp: string;
  db: string;
  redis: string;
  queues: Record<string, QueueStat>;
}

interface SystemPayload {
  status: string;
  timestamp: string;
  uptime: number;
  storageRoot: string;
  storageWritable: boolean;
  ai: { provider: string; model: string };
  ffmpeg: { path: string; exists: boolean; probeExists: boolean };
}

interface OverviewPayload {
  contentCount: number;
  publishedCount: number;
  failedCount: number;
  scheduledCount: number;
  pendingApprovals: number;
  activeChannels: number;
  activeCampaigns: number;
  dataSource: string;
  lastSyncedAt: string | null;
}

const isUp = (v?: string) => v === "connected" || v === "ok" || v === "up";

function StatusDot({ ok, label }: { ok: boolean; label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <span
        className="w-2.5 h-2.5 rounded-full"
        style={{ background: ok ? "var(--success)" : "var(--error)" }}
        aria-hidden
      />
      <span className={ok ? "text-[var(--success)]" : "text-[var(--error)]"}>
        {label ?? (ok ? "OK" : "DOWN")}
      </span>
    </span>
  );
}

export default function MonitoringPage() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [system, setSystem] = useState<SystemPayload | null>(null);
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      setRefreshing(true);
      const [h, s, o] = await Promise.all([
        apiClient.get<HealthPayload>("/health"),
        apiClient.get<SystemPayload>("/health/system").catch(() => null),
        apiClient.get<OverviewPayload>("/analytics/overview").catch(() => null),
      ]);
      setHealth(h);
      setSystem(s);
      setOverview(o);
      setLastChecked(new Date());
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không lấy được trạng thái hệ thống",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, MONITORING_INTERVAL);
    return () => clearInterval(interval);
  }, [fetchAll]);

  const queues = health ? Object.entries(health.queues ?? {}) : [];
  const totalFailed = queues.reduce((acc, [, q]) => acc + (q.failed ?? 0), 0);
  const totalActive = queues.reduce((acc, [, q]) => acc + (q.active ?? 0), 0);
  const totalWaiting = queues.reduce((acc, [, q]) => acc + (q.waiting ?? 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Monitoring"
        description="Trạng thái realtime: Database, Redis, AI Provider, FFmpeg, hàng đợi worker và tổng quan hoạt động."
        actions={[
          {
            label: refreshing ? "Đang kiểm tra…" : "↻ Làm mới",
            onClick: fetchAll,
            variant: "primary",
          },
        ]}
      />

      {error && (
        <div className="surface-card p-3 text-sm text-[var(--error)]">
          {error}
        </div>
      )}

      {loading ? (
        <Skeleton className="h-64 w-full rounded-md" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="surface-card p-4">
              <p className="text-xs uppercase tracking-wider text-[var(--text-3)] mb-2">
                PostgreSQL
              </p>
              <StatusDot
                ok={isUp(health?.db)}
                label={health?.db ?? "unknown"}
              />
            </div>
            <div className="surface-card p-4">
              <p className="text-xs uppercase tracking-wider text-[var(--text-3)] mb-2">
                Redis
              </p>
              <StatusDot
                ok={isUp(health?.redis)}
                label={health?.redis ?? "unknown"}
              />
            </div>
            <div className="surface-card p-4">
              <p className="text-xs uppercase tracking-wider text-[var(--text-3)] mb-2">
                AI Provider
              </p>
              <p className="text-sm font-medium capitalize">
                {system?.ai.provider ?? "—"}
              </p>
              <p className="text-xs text-[var(--text-3)]">
                model: {system?.ai.model ?? "—"}
              </p>
            </div>
            <div className="surface-card p-4">
              <p className="text-xs uppercase tracking-wider text-[var(--text-3)] mb-2">
                FFmpeg
              </p>
              <StatusDot
                ok={Boolean(system?.ffmpeg.exists)}
                label={system?.ffmpeg.exists ? "sẵn sàng" : "không tìm thấy"}
              />
            </div>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold text-[var(--text-1)]">
                Worker queues
              </h2>
              <span className="text-xs text-[var(--text-3)]">
                {queues.length} queue · {totalActive} đang chạy · {totalWaiting}{" "}
                chờ ·{" "}
                <span className={totalFailed > 0 ? "text-[var(--error)]" : ""}>
                  {totalFailed} lỗi
                </span>
              </span>
            </div>
            {queues.length === 0 ? (
              <p className="text-sm text-[var(--text-3)]">
                Không có dữ liệu queue.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wider text-[var(--text-3)] border-b border-[var(--border)]">
                    <tr>
                      <th className="py-2 pr-4">Queue</th>
                      <th className="py-2 pr-4">Waiting</th>
                      <th className="py-2 pr-4">Active</th>
                      <th className="py-2 pr-4">Delayed</th>
                      <th className="py-2 pr-4">Failed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {queues.map(([name, q]) => (
                      <tr
                        key={name}
                        className="border-b border-[var(--border)] last:border-0"
                      >
                        <td className="py-2 pr-4 font-medium">{name}</td>
                        <td className="py-2 pr-4">{q.waiting}</td>
                        <td className="py-2 pr-4">{q.active}</td>
                        <td className="py-2 pr-4">{q.delayed}</td>
                        <td
                          className={`py-2 pr-4 ${q.failed > 0 ? "text-[var(--error)]" : ""}`}
                        >
                          {q.failed}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Nội dung", value: overview?.contentCount ?? 0 },
              { label: "Đã xuất bản", value: overview?.publishedCount ?? 0 },
              { label: "Chờ duyệt", value: overview?.pendingApprovals ?? 0 },
              {
                label: "Campaign hoạt động",
                value: overview?.activeCampaigns ?? 0,
              },
            ].map((s) => (
              <div key={s.label} className="surface-card p-4">
                <p className="text-xs text-[var(--text-3)]">{s.label}</p>
                <p className="text-2xl font-bold text-[var(--text-1)]">
                  {s.value}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-3)]">
            <span>
              Uptime: {system ? `${Math.floor(system.uptime / 60)} phút` : "—"}
            </span>
            <span>
              Storage: {system?.storageRoot ?? "—"}{" "}
              {system && !system.storageWritable && (
                <span className="text-[var(--error)]">(không ghi được)</span>
              )}
            </span>
            <span>
              Lần kiểm tra:{" "}
              {lastChecked ? lastChecked.toLocaleTimeString("vi-VN") : "—"}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
