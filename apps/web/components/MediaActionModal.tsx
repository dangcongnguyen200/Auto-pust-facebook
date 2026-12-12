"use client";

import { useState } from "react";

export interface MediaActionModalProps {
  open: boolean;
  onClose: () => void;
  /** URL file để tải về / xem trước */
  fileUrl?: string;
  fileName: string;
  /** ID của asset để tạo publishing job "đăng ngay" */
  contentId?: string;
  channels?: { id: string; name: string; type: string }[];
  onPublish?: (channelId: string) => Promise<void>;
  onDownload?: () => void;
}

/**
 * Popup "Đăng ngay / Tải về" hiển thị sau khi tạo ảnh/video thành công.
 * - Đăng ngay: đẩy vào hàng đợi BullMQ để auto đăng.
 * - Tải về: tải file trực tiếp về máy.
 */
export default function MediaActionModal({
  open,
  onClose,
  fileUrl,
  fileName,
  channels = [],
  onPublish,
  onDownload,
}: MediaActionModalProps) {
  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const handleDownload = () => {
    if (onDownload) return onDownload();
    if (!fileUrl) return;
    const a = document.createElement("a");
    a.href = fileUrl;
    a.download = fileName;
    a.target = "_blank";
    a.rel = "noopener";
    a.click();
  };

  const handlePublish = async () => {
    if (!channelId || !onPublish) return;
    setPublishing(true);
    setError("");
    try {
      await onPublish(channelId);
      setPublished(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng bài thất bại");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm p-4">
      <div className="glass-strong rounded-2xl p-6 w-full max-w-md border border-[var(--glass-border)] shadow-2xl">
        <h2 className="text-lg font-bold text-[var(--text-1)] mb-1">
          ✅ Đã tạo xong: {fileName}
        </h2>
        <p className="text-sm text-[var(--text-2)] mb-5">
          Bạn muốn làm gì với file này?
        </p>

        {published ? (
          <div className="rounded-xl bg-[var(--success-500)]/15 border border-[var(--success-500)]/30 p-4 mb-4 text-sm text-[var(--success-500)]">
            🚀 Đã đưa vào hàng đợi đăng bài! Hệ thống sẽ tự động đăng sau ít
            phút.
          </div>
        ) : (
          <div className="space-y-3 mb-4">
            <button
              onClick={handleDownload}
              className="w-full h-11 rounded-xl border border-[var(--border)] text-sm font-medium hover:bg-[var(--surface-3)] transition flex items-center justify-center gap-2"
            >
              ⬇️ Tải về máy (tự đăng thủ công)
            </button>
            <div className="flex items-center gap-2 text-xs text-[var(--text-3)] justify-center">
              <span className="h-px flex-1 bg-[var(--border)]" />
              hoặc
              <span className="h-px flex-1 bg-[var(--border)]" />
            </div>
            {channels.length === 0 ? (
              <p className="text-xs text-center text-[var(--text-3)]">
                Chưa có kênh đăng nào — thêm ở trang Connections
              </p>
            ) : (
              <div className="space-y-2">
                <select
                  value={channelId}
                  onChange={(e) => setChannelId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[var(--border)] text-sm bg-[var(--surface-3)]"
                >
                  {channels.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.type})
                    </option>
                  ))}
                </select>
                <button
                  onClick={handlePublish}
                  disabled={publishing || !channelId}
                  className="btn-primary w-full h-11 text-sm"
                >
                  {publishing
                    ? "Đang đẩy vào hàng đợi…"
                    : "🚀 Đăng ngay (auto)"}
                </button>
              </div>
            )}
          </div>
        )}

        {error && (
          <p className="text-sm text-[var(--danger-500)] mb-3">{error}</p>
        )}

        <button
          onClick={onClose}
          className="w-full h-10 rounded-xl text-sm text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-3)] transition"
        >
          {published ? "Đóng" : "Để sau"}
        </button>
      </div>
    </div>
  );
}
