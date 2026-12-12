"use client";

import { useRef, useState } from "react";
import PageHeader from "@/components/PageHeader";
import { EmptyState, Skeleton, MediaThumb } from "@/components/ui";
import {
  useVideoList,
  useExtractFrames,
  useExtractJob,
  useSelectFrame,
  useSaveFrames,
  useUploadMedia,
  mediaUrl,
  storageUrl,
} from "@/hooks/useMedia";

const STEPS = ["Chọn video", "Cấu hình", "Chọn frame", "Lưu"];

const ACCEPTED_VIDEO = ["video/mp4", "video/quicktime", "video/webm"];
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export default function VideoToImagePage() {
  const [step, setStep] = useState(0);
  const [assetId, setAssetId] = useState<string | null>(null);
  const [intervalSec, setIntervalSec] = useState(2);
  const [maxFrames, setMaxFrames] = useState(10);
  const [jobId, setJobId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const videos = useVideoList({ page: 1, limit: 24 });
  const uploadMedia = useUploadMedia();
  const extract = useExtractFrames();
  const extractJob = useExtractJob(jobId);
  const selectFrame = useSelectFrame(jobId);
  const saveFrames = useSaveFrames();

  const frames = extractJob.data?.frames ?? [];
  const jobStatus = extractJob.data?.job.status;
  const selectedCount = frames.filter((f) => f.selected).length;

  const handleVideoFile = (file: File) => {
    setUploadError(null);
    const okType =
      ACCEPTED_VIDEO.includes(file.type) || /\.(mp4|mov|webm|m4v)$/i.test(file.name);
    if (!okType) {
      setUploadError("Chỉ hỗ trợ MP4, MOV, WEBM");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setUploadError("Video tối đa 100MB");
      return;
    }
    setLocalPreview(URL.createObjectURL(file));
    uploadMedia.mutate(file, {
      onSuccess: (asset) => {
        setAssetId(asset.id);
        setStep(1);
      },
      onError: (e) =>
        setUploadError(
          e instanceof Error ? e.message : "Upload video thất bại",
        ),
    });
  };

  const startExtract = () => {
    if (!assetId) return;
    extract.mutate(
      { assetId, method: "INTERVAL", interval: intervalSec, maxFrames },
      {
        onSuccess: (res) => {
          setJobId(res.job.id);
          setStep(2);
        },
      },
    );
  };

  return (
    <div>
      <PageHeader
        title="Video to Image"
        description="Trích xuất frame từ video thành ảnh"
      />

      {/* STEPPER */}
      <div className="flex items-center gap-2 mb-6">
        {STEPS.map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            <span
              className={`px-3 h-8 grid place-items-center rounded-full text-xs font-medium ${
                i === step
                  ? "bg-[var(--primary-500)] text-white"
                  : i < step
                    ? "bg-[var(--primary-500)]/15 text-[var(--primary-600)]"
                    : "surface-card text-[var(--text-3)]"
              }`}
            >
              {i + 1}. {s}
            </span>
            {i < STEPS.length - 1 && (
              <span className="text-[var(--text-3)]">→</span>
            )}
          </div>
        ))}
      </div>

      {/* STEP 1: chọn video */}
      {step === 0 && (
        <>
          {/* Upload từ máy tính — không phụ thuộc Video Studio */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) handleVideoFile(f);
            }}
            className="surface-card border-dashed border-2 border-[var(--border)] p-5 mb-4 flex flex-col md:flex-row md:items-center gap-4"
          >
            <div className="flex-1">
              <p className="text-sm font-medium text-[var(--text-1)]">
                Kéo thả video vào đây hoặc chọn từ máy tính
              </p>
              <p className="text-xs text-[var(--text-3)] mt-1">
                Hỗ trợ MP4, MOV, WEBM · tối đa 100MB
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploadMedia.isPending}
              className="btn-primary px-4 h-10 text-sm whitespace-nowrap"
            >
              {uploadMedia.isPending
                ? "Đang upload…"
                : "📁 Chọn video từ máy tính"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleVideoFile(f);
                e.target.value = "";
              }}
            />
          </div>

          {uploadError && (
            <p className="text-sm text-[var(--danger)] mb-3">{uploadError}</p>
          )}

          {localPreview && uploadMedia.isPending && (
            <video
              src={localPreview}
              controls
              className="w-full max-h-64 rounded-xl bg-black mb-4"
            />
          )}

          <p className="text-sm text-[var(--text-2)] mb-2">
            Hoặc chọn video có sẵn trong thư viện
          </p>

          {videos.isLoading ? (
            <Skeleton className="h-64" />
          ) : (videos.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon="🎬"
              title="Chưa có video nào"
              description="Chọn video từ máy tính ở trên, hoặc tạo video trong Video Studio"
            />
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {videos.data!.items.map((v) => {
                const url = mediaUrl(v.variants?.[0]);
                return (
                  <button
                    key={v.id}
                    onClick={() => {
                      setAssetId(v.id);
                      setStep(1);
                    }}
                    className={`surface-card overflow-hidden text-left ring-2 transition ${
                      assetId === v.id
                        ? "ring-[var(--primary-500)]"
                        : "ring-transparent"
                    }`}
                  >
                    {url ? (
                      <video
                        src={url}
                        preload="metadata"
                        muted
                        className="h-32 w-full object-cover bg-black"
                      />
                    ) : (
                      <div className="h-32 bg-[var(--surface-2)] grid place-items-center text-3xl">
                        🎬
                      </div>
                    )}
                    <p className="p-2 text-xs text-[var(--text-2)] line-clamp-2">
                      {v.prompt ?? v.title ?? v.id.slice(0, 8)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* STEP 2: cấu hình */}
      {step === 1 && (
        <div className="surface-card p-6 max-w-lg space-y-4">
          <div>
            <label className="block text-sm text-[var(--text-2)] mb-1">
              Khoảng cách giữa các frame: {intervalSec}s
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={intervalSec}
              onChange={(e) => setIntervalSec(Number(e.target.value))}
              className="w-full"
            />
          </div>
          <div>
            <label className="block text-sm text-[var(--text-2)] mb-1">
              Số frame tối đa: {maxFrames}
            </label>
            <input
              type="range"
              min={1}
              max={20}
              value={maxFrames}
              onChange={(e) => setMaxFrames(Number(e.target.value))}
              className="w-full"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setStep(0)}
              className="px-4 h-10 rounded-lg border border-[var(--border)] text-sm"
            >
              ‹ Quay lại
            </button>
            <button
              onClick={startExtract}
              disabled={extract.isPending}
              className="px-5 h-10 rounded-lg bg-[var(--primary-500)] text-white text-sm font-medium disabled:opacity-50"
            >
              {extract.isPending ? "Đang xử lý…" : "Extract frames"}
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: chọn frame */}
      {step === 2 && (
        <>
          <p className="text-sm text-[var(--text-2)] mb-4">
            Trạng thái job: <b>{jobStatus}</b>
            {jobStatus === "COMPLETED" &&
              ` — ${selectedCount}/${frames.length} frame đã chọn`}
          </p>
          {jobStatus === "COMPLETED" && frames.length === 0 ? (
            <EmptyState
              icon="🎞️"
              title="Không có frame nào"
              description="Video quá ngắn với interval hiện tại"
            />
          ) : (
            <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
              {frames.map((f) => (
                <div
                  key={f.id}
                  className="surface-card overflow-hidden relative ring-2 transition"
                >
                  <button
                    type="button"
                    onClick={() => selectFrame.mutate({ frameId: f.id })}
                    className="w-full"
                  >
                    <span className="absolute top-1 left-1 z-10 text-[10px] bg-black/60 text-white px-1 rounded">
                      #{f.frameNumber} · {f.timestamp.toFixed(1)}s
                    </span>
                    {f.selected && (
                      <span className="absolute top-1 right-1 z-10 text-[var(--primary-500)] text-lg">
                        ✓
                      </span>
                    )}
                    <MediaThumb
                      src={storageUrl(f.storagePath)}
                      alt={`frame ${f.frameNumber}`}
                      type="IMAGE"
                      className="h-24 w-full"
                    />
                    <span className="block p-1 text-[10px] text-[var(--text-3)]">
                      Blur: {f.blurScore?.toFixed(0) ?? "—"}
                    </span>
                  </button>
                  <a
                    href={storageUrl(f.storagePath)}
                    download={`frame-${f.frameNumber}.jpg`}
                    onClick={(e) => e.stopPropagation()}
                    className="block text-center py-1 text-[10px] border-t border-[var(--border)] hover:bg-[var(--surface-3)]"
                  >
                    ⬇ Tải frame
                  </a>
                </div>
              ))}
            </div>
          )}
          <div className="flex gap-2 mt-6">
            <button
              onClick={() => setStep(1)}
              className="px-4 h-10 rounded-lg border border-[var(--border)] text-sm"
            >
              ‹ Cấu hình lại
            </button>
            <button
              onClick={() => setStep(3)}
              disabled={selectedCount === 0}
              className="px-5 h-10 rounded-lg bg-[var(--primary-500)] text-white text-sm font-medium disabled:opacity-50"
            >
              Tiếp ›
            </button>
          </div>
        </>
      )}

      {/* STEP 4: lưu */}
      {step === 3 && (
        <div className="surface-card p-8 max-w-md text-center space-y-4">
          <p className="text-lg font-medium text-[var(--text-1)]">
            Lưu {selectedCount} frame đã chọn?
          </p>
          <p className="text-sm text-[var(--text-2)]">
            Mỗi frame sẽ trở thành một Media Asset (IMAGE) trong Media Library.
          </p>
          <div className="flex gap-2 justify-center">
            <button
              onClick={() => setStep(2)}
              className="px-4 h-10 rounded-lg border border-[var(--border)] text-sm"
            >
              ‹ Quay lại
            </button>
            <button
              onClick={() =>
                jobId &&
                saveFrames.mutate(jobId, {
                  onSuccess: (r) =>
                    alert(`Đã lưu ${r.savedCount} ảnh vào Media Library`),
                })
              }
              disabled={saveFrames.isPending}
              className="px-5 h-10 rounded-lg bg-[var(--primary-500)] text-white text-sm font-medium disabled:opacity-50"
            >
              {saveFrames.isPending
                ? "Đang lưu…"
                : `💾 Save ${selectedCount} Selected`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
