"use client";

import { useMemo, useRef, useState, useEffect } from "react";
import PageHeader from "@/components/PageHeader";
import {
  EmptyState,
  ErrorState,
  Skeleton,
  StatusBadge,
  MediaThumb,
} from "@/components/ui";
import {
  useImageList,
  useUploadImage,
  useImagesToVideo,
  useVideoDetail,
  mediaUrl,
  type MediaAsset,
} from "@/hooks/useMedia";

const MOTIONS: { value: string; label: string; hint: string }[] = [
  { value: "zoom_in", label: "Zoom vào", hint: "Camera tiến dần vào ảnh" },
  { value: "zoom_out", label: "Zoom ra", hint: "Camera lùi ra khỏi ảnh" },
  { value: "pan_left", label: "Pan trái", hint: "Camera trượt sang trái" },
  { value: "pan_right", label: "Pan phải", hint: "Camera trượt sang phải" },
  { value: "static", label: "Đứng yên", hint: "Không chuyển động" },
];

const RATIOS = [
  { value: "16:9", label: "16:9 (Ngang)" },
  { value: "9:16", label: "9:16 (Dọc)" },
  { value: "1:1", label: "1:1 (Vuông)" },
];

export default function ImageToVideoPage() {
  const [selected, setSelected] = useState<string[]>([]);
  const [motion, setMotion] = useState("zoom_in");
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [durationPerImage, setDurationPerImage] = useState(4);
  const [textOverlay, setTextOverlay] = useState("");
  const [videoId, setVideoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // State cho multi-upload management
  const [imageUploads, setImageUploads] = useState<
    | { id: string; file: File; progress: number; status: "uploading" | "done" | "error" }
    | undefined
  >(undefined);
  const [manualSelectedFiles, setManualSelectedFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);

  // Effect: handle upload completion
  useEffect(() => {
    if (imageUploads?.status === "done" && imageUploads?.id) {
      setSelected((prev) => [...prev, imageUploads.id]);
      setImageUploads(undefined);
    }
  }, [imageUploads]);

  const images = useImageList({ page: 1, limit: 100 });
  const upload = useUploadImage();
  const createVideo = useImagesToVideo();
  const video = useVideoDetail(videoId ?? "");

  const items = useMemo(
    () => (images.data?.items ?? []).filter((i) => i.status === "GENERATED"),
    [images.data],
  );

  const toggle = (id: string) =>
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const move = (id: string, dir: -1 | 1) =>
    setSelected((prev) => {
      const idx = prev.indexOf(id);
      if (idx < 0) return prev;
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });

  const onUpload = (file: File) => {
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Chỉ hỗ trợ file ảnh (JPG, PNG, WEBP)");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError("Ảnh tối đa 20MB");
      return;
    }
    upload.mutate(file, {
      onSuccess: (asset) =>
        setImageUploads({ id: asset.id, file, progress: 100, status: "done" }),
      onError: (e) =>
        setImageUploads({ id: undefined, file, progress: 0, status: "error" }),
    });
  };

  const start = () => {
    setError(null);
    if (selected.length === 0) {
      setError("Chọn ít nhất 1 ảnh");
      return;
    }
    createVideo.mutate(
      {
        imageAssetIds: selected,
        aspectRatio,
        durationPerImage,
        motion,
        textOverlay: textOverlay.trim() || undefined,
      },
      {
        onSuccess: (res) => setVideoId(res.asset.id),
        onError: (e) => setError(e instanceof Error ? e.message : "Tạo video thất bại"),
      },
    );
  };

  const totalDuration = selected.length * durationPerImage;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Image to Video"
        description="Ghép ảnh thành video có chuyển động camera (Ken Burns) bằng FFmpeg"
      />

      <div className="surface-card p-3 text-xs text-[var(--text-2)] leading-relaxed">
        <b className="text-[var(--warning)]">Lưu ý:</b> Hệ thống hiện chưa cấu hình
        provider AI image-to-video (ví dụ Runway/Kling). Chế độ này tạo video từ{" "}
        <b>ảnh tĩnh</b> bằng hiệu ứng camera Ken Burns của FFmpeg — không phải AI
        sinh chuyển động thực.
      </div>

      {error && (
        <div className="surface-card p-3 border border-[var(--danger)] text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {videoId ? (
        <ResultPanel
          video={video.data ?? null}
          isLoading={video.isLoading}
          onReset={() => {
            setVideoId(null);
            setSelected([]);
          }}
        />
      ) : (
        <div className="grid lg:grid-cols-3 gap-4">
          {/* LEFT: chọn ảnh */}
          <div className="lg:col-span-2 space-y-3">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) onUpload(f);
              }}
              className="surface-card border-dashed border-2 border-[var(--border)] p-6 text-center"
            >
              <p className="text-sm text-[var(--text-2)] mb-2">
                Kéo thả ảnh vào đây để upload
              </p>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={upload.isPending}
                className="btn-secondary px-4 h-10 text-sm"
              >
                {upload.isPending ? "Đang upload…" : "📁 Chọn ảnh từ máy tính"}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUpload(f);
                  e.target.value = "";
                }}
              />
            </div>

            {images.isLoading ? (
              <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
                {Array.from({ length: 10 }).map((_, i) => (
                  <Skeleton key={i} className="h-24" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                icon="🖼️"
                title="Chưa có ảnh nào"
                description="Tạo ảnh trong Image Studio hoặc upload từ máy tính"
              />
            ) : (
              <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
                {items.map((img) => {
                  const active = selected.includes(img.id);
                  const order = selected.indexOf(img.id) + 1;
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => toggle(img.id)}
                      className={`surface-card overflow-hidden relative ring-2 transition ${
                        active ? "ring-[var(--primary-500)]" : "ring-transparent"
                      }`}
                    >
                      {active && (
                        <span className="absolute top-1 left-1 z-10 w-5 h-5 grid place-items-center rounded-full bg-[var(--primary-500)] text-white text-[10px] font-bold">
                          {order}
                        </span>
                      )}
                      <MediaThumb
                        src={mediaUrl(img.variants?.[0])}
                        alt={img.prompt ?? ""}
                        type="IMAGE"
                        className="h-24 w-full"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: cấu hình */}
          <div className="surface-card p-4 space-y-4 h-fit">
            <h2 className="section-title">Cấu hình video</h2>

            <div>
              <label className="input-label">Tỷ lệ</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
                className="select-field"
              >
                {RATIOS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="input-label">Chuyển động</label>
              <select
                value={motion}
                onChange={(e) => setMotion(e.target.value)}
                className="select-field"
              >
                {MOTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-[var(--text-3)] mt-1">
                {MOTIONS.find((m) => m.value === motion)?.hint}
              </p>
            </div>

            <div>
              <label className="input-label">
                Thời lượng mỗi ảnh: {durationPerImage}s
              </label>
              <input
                type="range"
                min={2}
                max={15}
                value={durationPerImage}
                onChange={(e) => setDurationPerImage(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <label className="input-label">Text overlay (tuỳ chọn)</label>
              <input
                value={textOverlay}
                onChange={(e) => setTextOverlay(e.target.value)}
                placeholder="Tiêu đề hiển thị trên ảnh đầu"
                className="input-field"
                maxLength={80}
              />
            </div>

            <div className="text-xs text-[var(--text-2)] bg-[var(--surface-2)] rounded-lg p-2">
              Đã chọn <b>{selected.length}</b> ảnh · Tổng thời lượng ~{" "}
              <b>{totalDuration}s</b>
            </div>

            {selected.length > 1 && (
              <div className="space-y-1">
                <p className="input-label mb-1">Thứ tự ảnh</p>
                {selected.map((id, i) => (
                  <div
                    key={id}
                    className="flex items-center gap-2 text-xs text-[var(--text-2)]"
                  >
                    <span className="w-5 text-center">{i + 1}</span>
                    <span className="flex-1 truncate">
                      {items.find((x) => x.id === id)?.prompt ?? id.slice(0, 8)}
                    </span>
                    <button
                      type="button"
                      onClick={() => move(id, -1)}
                      className="px-1.5 rounded border border-[var(--border)]"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => move(id, 1)}
                      className="px-1.5 rounded border border-[var(--border)]"
                    >
                      ↓
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={start}
              disabled={createVideo.isPending || selected.length === 0}
              className="btn-primary w-full"
            >
              {createVideo.isPending ? "Đang gửi job…" : "🎬 Tạo video"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ResultPanel({
  video,
  isLoading,
  onReset,
}: {
  video: MediaAsset | null;
  isLoading: boolean;
  onReset: () => void;
}) {
  if (isLoading || !video) return <Skeleton className="h-72" />;

  const variant = video.variants?.[0];
  const url = mediaUrl(variant);
  const busy = video.status === "GENERATING";

  if (video.status === "FAILED") {
    return (
      <ErrorState
        title="Tạo video thất bại"
        description="Job render lỗi. Kiểm tra log worker (FFmpeg / file ảnh nguồn)."
        onRetry={onReset}
      />
    );
  }

  return (
    <div className="surface-card p-4 space-y-3">
      <div className="flex items-center gap-2">
        <h2 className="section-title">Video</h2>
        <StatusBadge status={video.status} />
      </div>

      {busy ? (
        <div className="p-6 text-center text-sm text-[var(--text-2)]">
          Đang render video… trang tự cập nhật khi xong.
        </div>
      ) : url ? (
        <>
          <video
            src={url}
            controls
            className="w-full max-h-[420px] rounded-xl bg-black"
          />
          <div className="flex gap-2">
            <a href={url} download={variant?.fileName ?? "video.mp4"} className="btn-secondary px-4 py-2 text-sm">
              ⬇ Tải xuống
            </a>
            <button type="button" onClick={onReset} className="btn-ghost px-4 py-2 text-sm">
              ↻ Tạo video khác
            </button>
          </div>
        </>
      ) : (
        <p className="text-sm text-[var(--text-2)]">Chưa có file video.</p>
      )}
    </div>
  );
}
