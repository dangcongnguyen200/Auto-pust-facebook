"use client";

import { useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import MediaActionModal from "@/components/MediaActionModal";
import { StatusBadge, EmptyState, Skeleton, MediaThumb } from "@/components/ui";
import {
  useImageList,
  useGenerateImage,
  useUploadImage,
  useDeleteImage,
  mediaUrl,
  useChannels,
  useCreatePublishingJob,
} from "@/hooks/useMedia";
import { useCreateContent } from "@/hooks/useContent";

const ASPECTS = ["1:1", "16:9", "9:16"];

const STYLE_PRESETS = [
  { key: "", label: "Mặc định", suffix: "" },
  {
    key: "product",
    label: "Studio sản phẩm",
    suffix:
      ", professional product photography, studio lighting, white background, high detail, 8k",
  },
  {
    key: "banner",
    label: "Banner quảng cáo",
    suffix:
      ", advertising banner, bold composition, vibrant colors, clean layout, 8k",
  },
  {
    key: "minimal",
    label: "Tối giản",
    suffix:
      ", minimalist design, clean negative space, soft pastel tones, elegant",
  },
  {
    key: "lifestyle",
    label: "Lifestyle",
    suffix:
      ", lifestyle photography, natural lighting, candid moment, warm tones",
  },
  {
    key: "cinematic",
    label: "Điện ảnh",
    suffix:
      ", cinematic shot, dramatic lighting, film grain, depth of field, movie still",
  },
];

export default function ImageStudioPage() {
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState("1:1");
  const [style, setStyle] = useState("");
  const [variantsCount, setVariantsCount] = useState(2);
  const [modalAsset, setModalAsset] = useState<{
    id: string;
    url?: string;
    fileName: string;
  } | null>(null);

  const { data, isLoading } = useImageList({ page: 1, limit: 24 });
  const generate = useGenerateImage();
  const upload = useUploadImage();
  const deleteImage = useDeleteImage();
  const { data: channels } = useChannels();
  const createPublishJob = useCreatePublishingJob();
  const createContent = useCreateContent();

  const items = data?.items ?? [];

  const handleGenerate = () => {
    if (!prompt.trim()) return;
    const preset = STYLE_PRESETS.find((p) => p.key === style);
    const fullPrompt = prompt.trim() + (preset?.suffix ?? "");
    generate.mutate({ prompt: fullPrompt, aspectRatio, variantsCount });
  };

  return (
    <div>
      <PageHeader
        title="Image Studio"
        description="Tạo ảnh AI chất lượng cao (Pollinations Flux) — ảnh thật, sắc nét"
      />

      {/* PROMPT PANEL */}
      <div className="surface-card p-6 mb-6 space-y-4">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Mô tả ảnh bạn muốn tạo… (ví dụ: 'professional photo of a ceramic mug on marble table')"
          rows={3}
          className="w-full px-3 py-2 rounded-xl border border-[var(--border)] text-sm resize-none"
        />
        {/* STYLE PRESETS */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-[var(--text-2)]">Style:</span>
          {STYLE_PRESETS.map((p) => (
            <button
              key={p.key}
              onClick={() => setStyle(p.key)}
              className={`px-3 h-8 rounded-xl border text-xs transition ${
                style === p.key
                  ? "btn-primary"
                  : "border-[var(--border)] hover:bg-[var(--surface-3)]"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[var(--text-2)]">Tỷ lệ:</span>
            {ASPECTS.map((a) => (
              <button
                key={a}
                onClick={() => setAspectRatio(a)}
                className={`px-3 h-8 rounded-xl border text-xs transition ${
                  aspectRatio === a
                    ? "btn-primary"
                    : "border-[var(--border)] hover:bg-[var(--surface-3)]"
                }`}
              >
                {a}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[var(--text-2)]">Số variant:</span>
            <input
              type="range"
              min={1}
              max={4}
              value={variantsCount}
              onChange={(e) => setVariantsCount(Number(e.target.value))}
              className="w-32"
            />
            <span>{variantsCount}</span>
          </div>
          <div className="flex-1" />
          <label className="px-4 h-10 inline-flex items-center rounded-xl border border-[var(--border)] text-sm cursor-pointer hover:bg-[var(--surface-3)] transition">
            {upload.isPending ? "Đang tải lên…" : "⬆ Tải ảnh lên"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload.mutate(f);
                e.target.value = "";
              }}
            />
          </label>
          <button
            onClick={handleGenerate}
            disabled={generate.isPending || !prompt.trim()}
            className="btn-primary px-5 h-10 text-sm"
          >
            {generate.isPending ? "Đang tạo…" : "✨ Generate"}
          </button>
        </div>
      </div>

      {/* GRID */}
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon="🖼️"
          title="Chưa có ảnh nào"
          description="Nhập prompt và nhấn Generate"
        />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {items.map((img) => {
            const variant = img.variants?.[0];
            const url = mediaUrl(variant);
            const isReady =
              img.status === "GENERATED" && url && variant?.format !== "bmp";
            const isFailed = img.status === "FAILED";
            return (
              <div
                key={img.id}
                className="surface-card overflow-hidden group relative lift"
              >
                <div className="h-48 bg-[var(--surface-3)] grid place-items-center">
                  {img.status === "GENERATING" ? (
                    <div className="flex flex-col items-center gap-2">
                      <div className="skeleton w-32 h-32 rounded-xl" />
                      <span className="text-xs text-[var(--text-3)] animate-pulse">
                        ⏳ Đang tạo… (Flux)
                      </span>
                    </div>
                  ) : isFailed ? (
                    <div className="flex flex-col items-center gap-2 text-center p-3">
                      <span className="text-3xl opacity-60">⚠️</span>
                      <p className="text-xs text-[var(--danger-500)]">
                        Tạo ảnh thất bại
                      </p>
                      <button
                        onClick={() =>
                          img.prompt &&
                          generate.mutate({
                            prompt: img.prompt,
                            aspectRatio,
                            variantsCount: 1,
                          })
                        }
                        className="px-3 h-7 rounded-lg border border-[var(--border)] text-xs hover:bg-[var(--surface-2)]"
                      >
                        ↻ Regenerate
                      </button>
                    </div>
                  ) : isReady ? (
                    <MediaThumb
                      src={url}
                      alt={img.prompt ?? ""}
                      type="IMAGE"
                      className="h-48 w-full cursor-pointer"
                      onRetry={() => window.location.reload()}
                    />
                  ) : (
                    <span className="text-4xl">🖼️</span>
                  )}
                </div>
                <div className="p-3">
                  <StatusBadge status={img.status} />
                  <p className="text-xs text-[var(--text-2)] mt-2 line-clamp-2">
                    {img.prompt ?? "(upload)"}
                  </p>
                </div>
                {/* CARD ACTIONS on hover */}
                {isReady && (
                  <div className="absolute top-2 right-2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition">
                    <button
                      onClick={() =>
                        setModalAsset({
                          id: img.id,
                          url,
                          fileName: variant?.fileName ?? "image.jpg",
                        })
                      }
                      title="Đăng ngay / Tải về"
                      className="px-2 h-7 rounded-lg bg-[var(--primary-500)] text-white text-xs"
                    >
                      🚀 Đăng / Tải
                    </button>
                    <a
                      href={url}
                      download={variant?.fileName ?? "image.jpg"}
                      target="_blank"
                      rel="noopener"
                      title="Tải xuống"
                      className="px-2 h-7 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-white text-xs text-center leading-7"
                    >
                      ⬇
                    </a>
                    <Link
                      href="/video-studio"
                      title="Gửi sang Video Studio"
                      className="px-2 h-7 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-white text-xs text-center leading-7"
                    >
                      🎬
                    </Link>
                    <button
                      onClick={() => deleteImage.mutate(img.id)}
                      title="Xóa"
                      className="px-2 h-7 rounded-lg bg-[var(--danger-500)] text-white text-xs"
                    >
                      ✕
                    </button>
                  </div>
                )}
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
            title: `Image ${modalAsset.fileName}`,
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
