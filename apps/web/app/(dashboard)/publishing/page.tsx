"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import { EmptyState, Skeleton, StatusBadge } from "@/components/ui";
import {
  useChannels,
  useCreateChannel,
  useDeleteChannel,
  useTestChannel,
  usePublishingJobs,
  useCreatePublishingJob,
  usePublishJob,
  useCancelJob,
} from "@/hooks/useMedia";
import { useContentList } from "@/hooks/useContent";

const TABS = ["Channels", "Tạo Job", "Jobs"];
const CHANNEL_TYPES = [
  { key: "facebook", label: "Facebook Page" },
  { key: "wordpress", label: "WordPress" },
  { key: "zalo", label: "Zalo OA" },
  { key: "mock", label: "Mock" },
];

export default function PublishingPage() {
  const [tab, setTab] = useState(0);

  const channels = useChannels();
  const createChannel = useCreateChannel();
  const deleteChannel = useDeleteChannel();
  const testChannel = useTestChannel();
  const jobs = usePublishingJobs({ page: 1, limit: 20 });
  const createJob = useCreatePublishingJob();
  const publishJob = usePublishJob();
  const cancelJob = useCancelJob();
  const contents = useContentList({ page: 1, limit: 50 });

  const [chName, setChName] = useState("");
  const [chType, setChType] = useState("facebook");
  const [jobContentId, setJobContentId] = useState("");
  const [jobChannelId, setJobChannelId] = useState("");
  const [jobSchedule, setJobSchedule] = useState("");

  return (
    <div>
      <PageHeader
        title="Publishing"
        description="Quản lý kênh đăng bài và job đăng tự động"
      />

      {/* TABS */}
      <div className="flex gap-1 mb-6">
        {TABS.map((t, i) => (
          <button
            key={t}
            onClick={() => setTab(i)}
            className={`px-4 h-9 rounded-lg text-sm ${
              tab === i ? "bg-[var(--primary-500)] text-white" : "surface-card"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* TAB CHANNELS */}
      {tab === 0 && (
        <>
          <div className="surface-card p-4 mb-4 flex flex-wrap gap-2 items-center">
            <input
              value={chName}
              onChange={(e) => setChName(e.target.value)}
              placeholder="Tên kênh"
              className="h-9 px-3 rounded-lg border border-[var(--border)] text-sm"
            />
            <select
              value={chType}
              onChange={(e) => setChType(e.target.value)}
              className="h-9 px-2 rounded-lg border border-[var(--border)] text-sm"
            >
              {CHANNEL_TYPES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              onClick={() =>
                chName.trim() &&
                createChannel.mutate(
                  { name: chName, type: chType },
                  { onSuccess: () => setChName("") },
                )
              }
              disabled={createChannel.isPending || !chName.trim()}
              className="px-4 h-9 rounded-lg bg-[var(--primary-500)] text-white text-sm disabled:opacity-50"
            >
              + Thêm kênh
            </button>
          </div>
          {channels.isLoading ? (
            <Skeleton className="h-40" />
          ) : (channels.data?.length ?? 0) === 0 ? (
            <EmptyState
              icon="🔗"
              title="Chưa có kênh nào"
              description="Thêm kênh để bắt đầu đăng bài"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {channels.data!.map((c) => (
                <div key={c.id} className="surface-card p-4 flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm">{c.name}</span>
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="text-xs text-[var(--text-3)]">{c.type}</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => testChannel.mutate(c.id)}
                      className="flex-1 px-3 h-8 rounded-lg border border-[var(--border)] text-xs hover:bg-[var(--surface-2)]"
                    >
                      Test
                    </button>
                    <button
                      onClick={() => deleteChannel.mutate(c.id)}
                      className="px-3 h-8 rounded-lg text-xs text-[var(--danger-500)] hover:bg-[var(--surface-2)]"
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* TAB CREATE JOB */}
      {tab === 1 && (
        <div className="surface-card p-6 max-w-lg space-y-4">
          <div>
            <label className="block text-sm text-[var(--text-2)] mb-1">
              Bài viết
            </label>
            <select
              value={jobContentId}
              onChange={(e) => setJobContentId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[var(--border)] text-sm"
            >
              <option value="">— Chọn bài viết —</option>
              {(contents.data?.items ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm text-[var(--text-2)] mb-1">
              Kênh
            </label>
            <select
              value={jobChannelId}
              onChange={(e) => setJobChannelId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[var(--border)] text-sm"
            >
              <option value="">— Chọn kênh —</option>
              {(channels.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.type})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm text-[var(--text-2)] mb-1">
              Lịch đăng (tùy chọn)
            </label>
            <input
              type="datetime-local"
              value={jobSchedule}
              onChange={(e) => setJobSchedule(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[var(--border)] text-sm"
            />
          </div>
          <button
            onClick={() =>
              jobContentId &&
              jobChannelId &&
              createJob.mutate(
                {
                  contentId: jobContentId,
                  channelId: jobChannelId,
                  scheduledAt: jobSchedule
                    ? new Date(jobSchedule).toISOString()
                    : undefined,
                },
                {
                  onSuccess: () => {
                    setTab(2);
                  },
                },
              )
            }
            disabled={createJob.isPending || !jobContentId || !jobChannelId}
            className="w-full h-10 rounded-lg bg-[var(--primary-500)] text-white text-sm font-medium disabled:opacity-50"
          >
            {createJob.isPending ? "Đang tạo…" : "Tạo Job"}
          </button>
        </div>
      )}

      {/* TAB JOBS */}
      {tab === 2 && (
        <>
          {jobs.isLoading ? (
            <Skeleton className="h-64" />
          ) : (jobs.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon="🚀"
              title="Chưa có job nào"
              description="Tạo job ở tab 'Tạo Job'"
            />
          ) : (
            <div className="surface-card overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-[var(--text-3)]">
                    <th className="py-3 px-4 font-medium">Bài viết</th>
                    <th className="py-3 px-4 font-medium">Kênh</th>
                    <th className="py-3 px-4 font-medium">Lịch</th>
                    <th className="py-3 px-4 font-medium">Trạng thái</th>
                    <th className="py-3 px-4 font-medium">Hành động</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.data!.items.map((j) => (
                    <tr key={j.id} className="border-b border-[var(--border)]">
                      <td className="py-2 px-4">{j.content.title}</td>
                      <td className="py-2 px-4 text-[var(--text-2)]">
                        {j.channel.name} ({j.channel.type})
                      </td>
                      <td className="py-2 px-4 text-[var(--text-2)]">
                        {j.scheduledAt
                          ? new Date(j.scheduledAt).toLocaleString("vi-VN")
                          : "—"}
                      </td>
                      <td className="py-2 px-4">
                        <StatusBadge status={j.status} />
                      </td>
                      <td className="py-2 px-4 flex gap-2">
                        {j.status === "PENDING" && (
                          <button
                            onClick={() => publishJob.mutate(j.id)}
                            disabled={publishJob.isPending}
                            className="px-3 h-8 rounded-lg bg-[var(--primary-500)] text-white text-xs disabled:opacity-50"
                          >
                            Đăng ngay
                          </button>
                        )}
                        {["PENDING", "PROCESSING"].includes(j.status) && (
                          <button
                            onClick={() => cancelJob.mutate(j.id)}
                            className="px-3 h-8 rounded-lg border border-[var(--border)] text-xs"
                          >
                            Hủy
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
