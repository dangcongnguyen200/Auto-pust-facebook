"use client";

import { useState, useEffect } from "react";
import { useToast } from "@/components/ToastProvider";
import { Skeleton } from "@/components/ui/Skeleton";
import { AlertTriangle, RefreshCw, Image, Video, CheckCircle, XCircle } from "lucide-react";

interface MediaThumbProps {
  mediaId?: string;
  organizationId?: string;
  type: "IMAGE" | "VIDEO" | "AUDIO";
  onError?: () => void;
  onRetry?: () => void;
  className?: string;
}

/**
 * Component hiển thị thumbnail/media một cách thông minh:
 * - Skeleton khi đang tải
 * - Hiển thị image/video khi file tồn tại
 * - Hiển thị lỗi + nút thử lại khi file bị missing
 * - Video có poster mặc định
 */
export function MediaThumb({
  mediaId,
  organizationId,
  type,
  onError,
  onRetry,
  className,
}: MediaThumbProps) {
  const [hasError, setHasError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  // Kiểm tra trạng thái media từ API
  useEffect(() => {
    if (!mediaId || !organizationId) {
      setIsLoading(false);
      return;
    }

    // Polling để kiểm tra trạng thái media
    const interval = setInterval(async () => {
      try {
        const response = await fetch(
          `/api/media/status?mediaId=${mediaId}&org=${organizationId}`
        );
        const data = await response.json();

        if (data.status === 'OK' && data.fileExists) {
          setIsLoading(false);
          clearInterval(interval);
        } else if (data.status === 'MISSING') {
          setHasError(true);
          setIsLoading(false);
          clearInterval(interval);
          toast("File media không tồn tại trên hệ thống", "error");
        }
      } catch (err) {
        // Bỏ qua lỗi polling
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [mediaId, organizationId, toast]);

  if (isLoading) {
    return <Skeleton className="h-24 w-full rounded-md" />;
  }

  if (hasError) {
    return (
      <div
        className={className || "rounded-md border border-[var(--border)] bg-[var(--surface-2)] p-4 text-center"}
      >
        <AlertTriangle className="w-5 h-5 mx-auto mb-2 text-[var(--warning-500)]" />
        <p className="text-sm text-[var(--text-2)] mb-2">
          File media không tồn tại
        </p>
        <button
          onClick={onRetry}
          className="px-3 py-1 text-sm text-[var(--primary-600)] rounded hover:bg-[var(--primary-500)] hover:text-white transition-colors"
        >
          Thử lại
        </button>
      </div>
    );
  }

  // Hiển thị media theo type
  return type === "VIDEO" ? (
    <video
      className={className || "rounded-md"}
      controls
      preload="metadata"
      poster="https://images.unsplash.com/photo-1502431146718-8e078120e4b7?w=400&h=225&fit=crop"
    >
      <source
        src={`/api/static/${mediaId}?org=${organizationId}`}
        type="video/mp4"
      />
      Your browser does not support the video tag.
    </video>
  ) : type === "AUDIO" ? (
    <audio
      className={className || "rounded-md"}
      controls
    >
      <source
        src={`/api/static/${mediaId}?org=${organizationId}`}
        type="audio/mpeg"
      />
      Your browser does not support the audio tag.
    </audio>
  ) : (
    <img
      className={className || "rounded-md"}
      src={`/api/static/${mediaId}?org=${organizationId}`}
      alt=""
      loading="lazy"
      onError={() => setHasError(true)}
    />
  );
}