"use client";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="surface-card p-10 max-w-lg mx-auto my-12 text-center space-y-4">
      <div className="text-5xl">⚠️</div>
      <h2 className="text-xl font-bold text-[var(--text-1)]">
        Đã xảy ra lỗi trang
      </h2>
      <p className="text-sm text-[var(--text-2)]">
        {error?.message || "Lỗi không xác định khi tải dữ liệu."}
      </p>
      <p className="text-xs text-[var(--text-3)]">
        Nếu thông báo lỗi đến từ tiện ích mở rộng trình duyệt (chrome-extension://), hãy thử mở trang trong cửa sổ ẩn danh hoặc tắt tiện ích xung đột.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="btn-primary px-6 h-10 text-sm"
      >
        ↻ Tải lại trang
      </button>
    </div>
  );
}
