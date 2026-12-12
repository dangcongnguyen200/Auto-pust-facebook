"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import MediaActionModal from "@/components/MediaActionModal";
import { StatusBadge, EmptyState, Skeleton } from "@/components/ui";
import {
  useVideoList,
  useGenerateVideo,
  useChannels,
  useCreatePublishingJob,
  mediaUrl,
} from "@/hooks/useMedia";
import { useCreateContent } from "@/hooks/useContent";

export default function VideoStudioPage() {
  const [prompt, setPrompt] = useState("");
  const [duration, setDuration] = useState(10);
  const [fps] = useState(24);
  const [modalAsset, setModalAsset] = useState<{
    id: string;
    url?: string;
    fileName: string;
  } | null>(null);

  const { data, isLoading } = useVideoList({ page: 1, limit: 12 });
  const generate = useGenerateVideo();
  const { data: channels } = useChannels();
  const createPublishJob = useCreatePublishingJob();
  const createContent = useCreateContent();

  const items = data?.items ?? [];

  return (
    <div>
      <PageHeader
        title="Video Studio"
        description="Tạo video AI thực tế (Pollinations keyframes + FFmpeg) — tối đa 170s, chia scene tự động"
      />

      {/* CONFIG PANEL */}
      <div className="surface-card p-6 mb-6 space-y-4">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Mô tả video bạn muốn tạo… (ví dụ: 'aerial view of Ha Long bay at sunrise, cinematic')"
          rows={3}
          className="w-full px-3 py-2 rounded-xl border border-[var(--border)] text-sm resize-none"
        />
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-[var(--text-2)]">Thời lượng:</span>
            <input
              type="range"
              min={4}
              max={170}
              step={1}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="w-56"
            />
            <span>
              {duration}s{" "}
              {duration >= 60 &&
                `(≈${Math.floor(duration / 60)}p${duration % 60}s)`}
            </span>
          </div>
          <div className="flex-1" />
          <button
            onClick={() =>
              prompt.trim() && generate.mutate({ prompt, duration, fps })
            }
            disabled={generate.isPending || !prompt.trim()}
            className="btn-primary px-5 h-10 text-sm"
          >
            {generate.isPending ? "Đang tạo…" : "🎬 Generate"}
          </button>
        </div>
        <p className="text-xs text-[var(--text-3)]">
          💡 Video dài được chia thành các scene ~5s, tạo keyframe bằng Flux rồi
          ghép bằng FFmpeg với hiệu ứng Ken Burns.
        </p>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon="🎬"
          title="Chưa có video nào"
          description="Nhập prompt và nhấn Generate"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {items.map((v) => {
            const variant = v.variants?.[0];
            const url = mediaUrl(variant);
            const isReady =
              v.status === "GENERATED" && url && variant?.format === "mp4";
            const isFailed = v.status === "FAILED";
            return (
              <div key={v.id} className="surface-card overflow-hidden lift">
                <div className="h-44 bg-[var(--surface-3)] grid place-items-center">
                  {v.status === "GENERATING" ? (
                    <div className="flex flex-col items-center gap-2">
                      <div className="skeleton w-40 h-24 rounded-xl" />
                      <span className="text-xs text-[var(--text-3)] animate-pulse">
                        ⏳ Rendering… (Flux scenes + FFmpeg)
                      </span>
                    </div>
                  ) : isFailed ? (
                    <div className="flex flex-col items-center gap-2">
                      <span className="text-3xl opacity-60">⚠️</span>
                      <p className="text-xs text-[var(--danger-500)]">Render thất bại</p>
                      <button
                        onClick={() =>
                          v.prompt && generate.mutate({ prompt: v.prompt, duration, fps })
                        }
                        className="px-3 h-7 rounded-lg border border-[var(--border)] text-xs hover:bg-[var(--surface-2)]"
                      >
                        ↻ Regenerate
                      </button>
                    </div>
                  ) : isReady ? (
                    <video
                      src={url}
                      controls
                      preload="metadata"
                      className="h-44 w-full object-cover cursor-pointer"
                      onClick={() =>
                        setModalAsset({
                          id: v.id,
                          url,
                          fileName: variant?.fileName ?? "video.mp4",
                        })
                      }
                    />
                  ) : (
                    <span className="text-xs text-[var(--danger-500)]">
                      ❌ Tạo thất bại
                    </span>
                  )}
                </div>
                <div className="p-3">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={v.status} />
                    {variant?.duration != null && (
                      <span className="text-xs text-[var(--text-3)]">
                        {variant.duration}s
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-2)] mt-2 line-clamp-2">
                    {v.prompt}
                  </p>
                  {v.videoScenes && v.videoScenes.length > 0 && (
                    <p className="text-xs text-[var(--text-3)] mt-1">
                      🎞 {v.videoScenes.length} scenes
                    </p>
                  )}
                  {isReady && (
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={() =>
                          setModalAsset({
                            id: v.id,
                            url,
                            fileName: variant?.fileName ?? "video.mp4",
                          })
                        }
                        className="btn-primary flex-1 h-8 text-xs"
                      >
                        🚀 Đăng ngay
                      </button>
                      <a
                        href={url}
                        download={variant?.fileName ?? "video.mp4"}
                        target="_blank"
                        rel="noopener"
                        className="flex-1 h-8 rounded-xl border border-[var(--border)] text-xs inline-flex items-center justify-center hover:bg-[var(--surface-3)] transition"
                      >
                        ⬇ Tải về
                      </a>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: Đăng ngay / Tải về */}
      <MediaActionModal
        open={!!modalAsset}
        onClose={() => setModalAsset(null)}
        fileUrl={modalAsset?.url}
        fileName={modalAsset?.fileName ?? ""}
        contentId={modalAsset?.id}
        channels={(channels ?? []).filter((c) => c.status === "CONNECTED")}
        onPublish={async (channelId) => {
          if (!modalAsset) return;
          const content = await createContent.mutateAsync({
            title: `Video ${modalAsset.fileName}`,
            prompt: modalAsset.fileName,
          });
          await createPublishJob.mutateAsync({
            contentId: content.id,
            channelId,
          });
        }}
      />
    </div>
  );
}
