"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import { EmptyState, Skeleton, StatusBadge, MediaThumb } from "@/components/ui";
import {
  useMediaList,
  useMediaCollections,
  useDeleteMedia,
  mediaUrl,
  type MediaAsset,
} from "@/hooks/useMedia";

const TABS = [
  { key: "", label: "Tất cả" },
  { key: "IMAGE", label: "Ảnh" },
  { key: "VIDEO", label: "Video" },
  { key: "AUDIO", label: "Audio" },
  { key: "DOCUMENT", label: "Tài liệu" },
];

export default function MediaLibraryPage() {
  const [tab, setTab] = useState("");
  const [search, setSearch] = useState("");
  const [inspected, setInspected] = useState<MediaAsset | null>(null);
  const { data, isLoading } = useMediaList({
    page: 1,
    limit: 48,
    type: tab,
    search,
  });
  const collections = useMediaCollections();
  const remove = useDeleteMedia();

  const items = data?.items ?? [];
  const variant = inspected?.variants?.[0];
  const inspectUrl = mediaUrl(variant);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Media Library"
        description="Tất cả ảnh, video và tài liệu của bạn"
      />

      {/* FILTER BAR thống nhất: tabs + collections count + search */}
      <div className="surface-card p-3 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1">
          {TABS.map((t) => {
            const count = collections.data?.find(
              (c) => c.name === t.key,
            )?.count;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3 h-9 rounded-xl text-sm transition ${
                  tab === t.key
                    ? "btn-primary"
                    : "border border-[var(--border)] hover:bg-[var(--surface-3)]"
                }`}
              >
                {t.label}
                {count != null && (
                  <span className="ml-1.5 text-xs opacity-70">{count}</span>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex-1" />
        <input
          type="search"
          placeholder="Tìm theo tên hoặc prompt…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 px-3 rounded-xl border border-[var(--border)] text-sm w-64"
        />
      </div>

      {/* GRID */}
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon="📁"
          title="Thư viện trống"
          description="Tạo ảnh hoặc video để bắt đầu, hoặc để AI viết bài và sinh media tự động"
          action={
            <div className="flex flex-wrap gap-2 justify-center mt-2">
              <a href="/image-studio" className="btn-primary px-4 h-9 rounded-xl text-sm inline-flex items-center">
                Tạo ảnh
              </a>
              <a href="/video-studio" className="px-4 h-9 rounded-xl text-sm border border-[var(--border)] inline-flex items-center">
                Tạo video
              </a>
              <a href="/content" className="px-4 h-9 rounded-xl text-sm border border-[var(--border)] inline-flex items-center">
                Content Studio
              </a>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {items.map((m) => {
            const v = m.variants?.[0];
            const url = mediaUrl(v);
            const isVideo = m.type === "VIDEO";
            // Phân loại đúng trạng thái thay vì gán tất cả l  "FILE HỎNG".
            const isProcessing = m.status === "GENERATING";
            const isFailed = m.status === "FAILED";
            const hasNoFile = !isProcessing && !v;
            const isBroken = isFailed || hasNoFile;
            const isPlayable = !isBroken && !isProcessing && (m.type === "IMAGE" || isVideo);
            return (
              <div
                key={m.id}
                className="surface-card overflow-hidden group relative lift cursor-pointer"
                onClick={() => setInspected(m)}
              >
                <div className="bg-[var(--surface-3)] grid place-items-center h-36">
                  {isProcessing ? (
                    <div className="flex flex-col items-center gap-1 p-2">
                      <span className="text-2xl animate-pulse">⏳</span>
                      <span className="text-[10px] text-[var(--info)] font-semibold">
                        ĐANG XỬ LÝ
                      </span>
                    </div>
                  ) : isBroken ? (
                    <div className="flex flex-col items-center gap-1 p-2">
                      <span className="text-2xl opacity-60">⚠️</span>
                      <span className="text-[10px] text-[var(--warning-500)] px-2 py-0.5 rounded-full bg-[var(--warning-500)]/15 font-semibold">
                        {isFailed ? "TẠO THẤT BẠI" : "CHƯA CÓ FILE"}
                      </span>
                    </div>
                  ) : isPlayable ? (
                    m.type === "IMAGE" ? (
                      <MediaThumb
                        src={url}
                        alt={v?.fileName ?? ""}
                        type="IMAGE"
                        className="h-36 w-full"
                      />
                    ) : (
                      <video
                        src={url}
                        className="h-36 w-full object-cover"
                        preload="metadata"
                        muted
                      />
                    )
                  ) : (
                    <span className="text-4xl py-6">
                      {m.type === "AUDIO"
                        ? "🎵"
                        : m.type === "DOCUMENT"
                          ? "📄"
                          : "🗂️"}
                    </span>
                  )}
                </div>
                <div className="p-2">
                  <div className="flex items-center gap-1">
                    <StatusBadge status={m.status} />
                  </div>
                  <span className="text-xs text-[var(--text-2)] truncate block mt-1">
                    {v?.fileName ?? m.prompt ?? m.id.slice(0, 8)}
                  </span>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    remove.mutate(m.id);
                  }}
                  className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 px-2 h-7 rounded-lg bg-[var(--danger-500)] text-white text-xs transition"
                >
                  Xóa
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* INSPECTOR DRAWER */}
      {inspected && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
          onClick={() => setInspected(null)}
        >
          <aside
            className="absolute right-0 top-0 h-full w-full max-w-md glass-strong border-l border-[var(--border)] p-6 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[var(--text-1)]">
                Chi tiết tài nguyên
              </h2>
              <button
                onClick={() => setInspected(null)}
                className="w-8 h-8 rounded-lg hover:bg-[var(--surface-3)] text-lg"
              >
                ✕
              </button>
            </div>

            {/* Preview */}
            <div className="rounded-xl overflow-hidden bg-[var(--surface-3)] mb-4 grid place-items-center min-h-48">
              {inspected.type === "IMAGE" && inspectUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={inspectUrl}
                  alt=""
                  className="w-full object-contain max-h-72"
                />
              )}
              {inspected.type === "VIDEO" && inspectUrl && (
                <video src={inspectUrl} controls className="w-full max-h-72" />
              )}
              {(inspected.type === "AUDIO" ||
                inspected.type === "DOCUMENT") && (
                <span className="text-6xl py-10">
                  {inspected.type === "AUDIO" ? "🎵" : "📄"}
                </span>
              )}
            </div>

            {/* Metadata */}
            <div className="space-y-2 text-sm mb-5">
              <MetaRow label="Tên file" value={variant?.fileName ?? "—"} />
              <MetaRow label="Loại" value={inspected.type} />
              <MetaRow label="Trạng thái" value={inspected.status} />
              <MetaRow label="Định dạng" value={variant?.format ?? "—"} />
              <MetaRow
                label="Kích thước"
                value={
                  variant
                    ? `${variant.width ?? "?"}×${variant.height ?? "?"}`
                    : "—"
                }
              />
              <MetaRow
                label="Dung lượng"
                value={
                  variant?.fileSize
                    ? `${(variant.fileSize / 1024).toFixed(1)} KB`
                    : "—"
                }
              />
              {variant?.duration != null && (
                <MetaRow label="Thời lượng" value={`${variant.duration}s`} />
              )}
              <MetaRow
                label="Ngày tạo"
                value={new Date(inspected.createdAt).toLocaleString("vi-VN")}
              />
              {inspected.prompt && (
                <MetaRow label="Prompt gốc" value={inspected.prompt} wrap />
              )}
            </div>

            {/* Actions */}
            <div className="grid grid-cols-2 gap-2">
              {inspectUrl && (
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `${window.location.origin}${inspectUrl}`,
                    );
                    alert("Đã sao chép URL!");
                  }}
                  className="h-10 rounded-xl border border-[var(--border)] text-sm hover:bg-[var(--surface-3)] transition"
                >
                  📋 Sao chép URL
                </button>
              )}
              {inspectUrl && (
                <a
                  href={inspectUrl}
                  download={variant?.fileName ?? "file"}
                  target="_blank"
                  rel="noopener"
                  className="h-10 rounded-xl border border-[var(--border)] text-sm inline-flex items-center justify-center hover:bg-[var(--surface-3)] transition"
                >
                  ⬇ Tải xuống
                </a>
              )}
              <button
                onClick={() => {
                  remove.mutate(inspected.id);
                  setInspected(null);
                }}
                className="col-span-2 h-10 rounded-xl bg-[var(--danger-500)]/80 hover:bg-[var(--danger-500)] text-white text-sm transition"
              >
                🗑 Xóa tài nguyên
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function MetaRow({
  label,
  value,
  wrap,
}: {
  label: string;
  value: string;
  wrap?: boolean;
}) {
  return (
    <div className="flex gap-3">
      <span className="w-24 shrink-0 text-[var(--text-3)]">{label}</span>
      <span
        className={`text-[var(--text-1)] ${wrap ? "break-words whitespace-pre-wrap" : "truncate"}`}
        title={value}
      >
        {value}
      </span>
    </div>
  );
}
