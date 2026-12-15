"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import PageHeader from "@/components/PageHeader";
import { StatCard, Skeleton, EmptyState, StatusBadge } from "@/components/ui";
import { useToast } from "@/components/ToastProvider";
import {
  useAnalyticsOverview,
  useAnalyticsTimeseries,
  useAnalyticsByChannel,
  useAnalyticsTopContent,
  usePublishingJobs,
} from "@/hooks/useMedia";

const QUICK_LINKS = [
  { href: "/content/new", label: "Tạo bài viết AI", icon: "✍️" },
  { href: "/image-studio", label: "Image Studio", icon: "🖼️" },
  { href: "/video-studio", label: "Video Studio", icon: "🎬" },
  { href: "/image-to-video", label: "Image to Video", icon: "📽️" },
  { href: "/publishing", label: "Publishing", icon: "🚀" },
  { href: "/automation", label: "Automation", icon: "⚡" },
];

const RANGES = [
  { key: "7", label: "7 ngày" },
  { key: "30", label: "30 ngày" },
  { key: "90", label: "90 ngày" },
];

export default function DashboardPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [range, setRange] = useState("30");
  const [syncing, setSyncing] = useState(false);

  const from = new Date(Date.now() - Number(range) * 24 * 3600_000)
    .toISOString()
    .slice(0, 10);

  const overview = useAnalyticsOverview({ from });
  const timeseries = useAnalyticsTimeseries({ metric: "posts", from });
  const byChannel = useAnalyticsByChannel({ from });
  const topContent = useAnalyticsTopContent({ limit: 5, from });
  const recentJobs = usePublishingJobs({ page: 1, limit: 5 });

  const aiStatus = useQuery({
    queryKey: ["ai", "status"],
    queryFn: () =>
      apiClient.get<{ mode: string; provider: string; model: string }>(
        "/ai/status",
      ),
  });

  const handleSyncInsights = async () => {
    setSyncing(true);
    try {
      const res = await apiClient.post<{
        checkedJobs: number;
        synced: number;
        errors: string[];
      }>("/analytics/sync", {});
      toast(
        `Đã kiểm tra ${res.checkedJobs} bài Facebook, đồng bộ ${res.synced} snapshot.`,
        res.synced > 0 ? "success" : "info",
      );
      qc.invalidateQueries({ queryKey: ["analytics"] });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Đồng bộ thất bại", "error");
    } finally {
      setSyncing(false);
    }
  };

  const ov = overview.data;
  const stats = [
    {
      label: "Tổng bài viết",
      value: ov?.contentCount ?? 0,
      icon: "📝",
      delta: `${ov?.draftCount ?? 0} nháp · ${ov?.approvedCount ?? 0} đã duyệt`,
    },
    {
      label: "Đã xuất bản",
      value: ov?.publishedCount ?? 0,
      icon: "✅",
      delta: `${ov?.scheduledCount ?? 0} đã lên lịch · ${ov?.failedCount ?? 0} lỗi`,
    },
    {
      label: "Ảnh & Video",
      value: ov?.totalMedia ?? (ov?.totalImages ?? 0) + (ov?.totalVideos ?? 0),
      icon: "🗂️",
      delta: `${ov?.totalImages ?? 0} ảnh · ${ov?.totalVideos ?? 0} video`,
    },
    {
      label: "Kênh & Chiến dịch",
      value: `${ov?.activeChannels ?? 0} / ${ov?.activeCampaigns ?? 0}`,
      icon: "🎯",
      delta: `${ov?.pendingApprovals ?? 0} chờ phê duyệt`,
    },
    {
      label: "Reach (Thực tế)",
      value: ov?.hasPlatformInsights
        ? (ov?.totalReach ?? 0).toLocaleString()
        : "—",
      icon: "📈",
      delta: ov?.hasPlatformInsights
        ? "Nguồn: Facebook Insights"
        : "Chưa đồng bộ Insights",
    },
    {
      label: "Engagement (Thực tế)",
      value: ov?.hasPlatformInsights
        ? (ov?.totalEngagement ?? 0).toLocaleString()
        : "—",
      icon: "💬",
      delta: ov?.hasPlatformInsights
        ? `${((ov?.engagementRate ?? 0) * 100).toFixed(1)}% rate`
        : "Nhấn Đồng bộ để lấy từ Meta",
    },
  ];

  const series = timeseries.data ?? [];
  const maxVal = Math.max(1, ...series.map((p) => p.value));
  const channels = byChannel.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Enterprise"
        description="Trung tâm điều hành sáng tạo nội dung, xuất bản đa kênh & hiệu quả thực tế."
        actions={[
          {
            label: syncing ? "Đang đồng bộ…" : "↻ Đồng bộ FB Insights",
            onClick: handleSyncInsights,
          },
          {
            label: "+ Tạo bài viết",
            href: "/content/new",
            variant: "primary",
          },
        ]}
      />

      {/* AI Provider Banner if mock or unconfigured */}
      {aiStatus.data && aiStatus.data.mode !== "live" && (
        <div className="surface-card p-4 border-l-4 border-[var(--warning-500)] flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <span className="font-semibold text-[var(--warning-500)]">
              AI đang ở chế độ {aiStatus.data.mode.toUpperCase()}
            </span>
            <span className="text-[var(--text-2)] ml-2">
              Thêm API Key OpenAI, Gemini hoặc Anthropic để AI sinh nội dung thực tế.
            </span>
          </div>
          <Link
            href="/api-management"
            className="px-3 h-8 rounded-lg bg-[var(--primary-500)] text-white text-xs font-medium inline-flex items-center"
          >
            🔑 Cấu hình API Key
          </Link>
        </div>
      )}

      {/* TOOLBAR */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 surface-card p-1">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRange(r.key)}
              className={`px-4 h-8 rounded-lg text-xs font-medium transition ${
                range === r.key
                  ? "btn-primary"
                  : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <Link
          href="/monitoring"
          className="text-xs text-[var(--primary-600)] hover:underline"
        >
          Xem báo cáo chi tiết →
        </Link>
      </div>

      {/* KPI GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
        {stats.map((stat) => (
          <StatCard
            key={stat.label}
            icon={stat.icon}
            label={stat.label}
            value={stat.value}
            delta={stat.delta}
          />
        ))}
      </div>

      {/* QUICK LINKS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {QUICK_LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="surface-card lift p-4 flex items-center gap-3"
          >
            <span className="text-xl">{l.icon}</span>
            <p className="font-medium text-[var(--text-1)] text-xs sm:text-sm truncate">
              {l.label}
            </p>
          </Link>
        ))}
      </div>

      {/* ANALYTICS + RECENT ACTIVITY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <div className="surface-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[var(--text-1)]">
                Bài đã xuất bản theo ngày ({range} ngày)
              </h2>
              <span className="text-xs text-[var(--text-3)]">
                Dữ liệu thực tế từ hệ thống
              </span>
            </div>
            {timeseries.isLoading ? (
              <Skeleton className="h-36" />
            ) : series.every((p) => p.value === 0) ? (
              <EmptyState
                icon="📊"
                title="Chưa có bài đăng trong khoảng thời gian này"
                description="Tạo bài viết và xuất bản lên kênh để theo dõi biểu đồ hoạt động."
              />
            ) : (
              <div className="flex items-end gap-1 h-36">
                {series.slice(-Number(range)).map((p) => (
                  <div
                    key={p.date}
                    title={`${p.date}: ${p.value} bài`}
                    className="flex-1 bg-gradient-to-t from-[var(--primary-500)] to-[var(--primary-400)]/60 rounded-t min-h-1 hover:opacity-80 transition"
                    style={{
                      height: `${Math.max(4, (p.value / maxVal) * 100)}%`,
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="surface-card p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-[var(--text-1)]">
                Hoạt động xuất bản gần đây
              </h2>
              <Link
                href="/publishing"
                className="text-xs text-[var(--primary-600)] hover:underline"
              >
                Tất cả jobs →
              </Link>
            </div>
            {(recentJobs.data?.items ?? []).length === 0 ? (
              <p className="text-sm text-[var(--text-3)]">
                Chưa có job xuất bản nào.
              </p>
            ) : (
              <div className="space-y-2">
                {recentJobs.data!.items.map((j) => (
                  <div
                    key={j.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-[var(--surface-3)] text-sm gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/content/${j.content.id}`}
                        className="font-medium text-[var(--text-1)] hover:underline truncate block"
                      >
                        {j.content.title}
                      </Link>
                      <p className="text-xs text-[var(--text-3)]">
                        {j.channel.name} ({j.channel.type}) ·{" "}
                        {new Date(j.createdAt).toLocaleString("vi-VN")}
                      </p>
                    </div>
                    <StatusBadge status={j.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT 4 */}
        <div className="lg:col-span-4 space-y-6">
          <div className="surface-card p-6">
            <h2 className="text-base font-semibold text-[var(--text-1)] mb-4">
              Theo kênh
            </h2>
            {channels.length === 0 ? (
              <p className="text-sm text-[var(--text-2)]">Chưa có dữ liệu.</p>
            ) : (
              <div className="space-y-3">
                {channels.map((c) => {
                  const maxC = Math.max(
                    ...channels.map((x) => x.publishedCount),
                    1,
                  );
                  return (
                    <div key={c.channelType}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="capitalize">{c.channelType}</span>
                        <span className="text-[var(--text-2)] text-xs">
                          {c.publishedCount} bài ·{" "}
                          {c.totalReach > 0
                            ? `${c.totalReach.toLocaleString()} reach`
                            : "Chưa sync reach"}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--surface-3)]">
                        <div
                          className="h-2 rounded-full bg-[var(--primary-500)]"
                          style={{
                            width: `${(c.publishedCount / maxC) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="surface-card p-6">
            <h2 className="text-base font-semibold text-[var(--text-1)] mb-4">
              Top nội dung
            </h2>
            {(topContent.data ?? []).length === 0 ? (
              <p className="text-sm text-[var(--text-2)]">Chưa có dữ liệu.</p>
            ) : (
              <ol className="space-y-2">
                {(topContent.data ?? []).map((c, i) => (
                  <li key={c.id} className="flex items-center gap-3 text-sm">
                    <span className="w-5 text-[var(--text-3)]">{i + 1}.</span>
                    <Link
                      href={`/content/${c.id}`}
                      className="flex-1 truncate text-[var(--primary-600)] hover:underline"
                    >
                      {c.title}
                    </Link>
                    <span className="text-[var(--text-2)] text-xs">
                      {c.totalReach > 0
                        ? `${c.totalReach.toLocaleString()} reach`
                        : `${c.publishedCount} lượt`}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
