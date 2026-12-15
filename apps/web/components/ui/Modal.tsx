import React, { useEffect } from "react";
import { cn } from "@/lib/utils";

interface ModalProps {
  isOpen?: boolean;
  /** Alias của isOpen (shadcn-style) */
  open?: boolean;
  onClose?: () => void;
  /** Alias của onClose (shadcn-style) */
  onOpenChange?: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  destroyOnClose?: boolean;
  className?: string;
  /** Ẩn footer mặc định (Huỷ/Xác nhận) khi form tự render nút riêng */
  hideFooter?: boolean;
}

/** Modal dialog component với dark mode support */
export function Modal({
  isOpen,
  open: openProp,
  onClose,
  onOpenChange,
  title,
  children,
  confirmText = "Xác nhận",
  cancelText = "Hủy",
  onConfirm,
  className,
  hideFooter = false,
}: ModalProps) {
  const open = Boolean(openProp ?? isOpen);
  const close = () => {
    onOpenChange?.(false);
    onClose?.();
  };

  // Đóng bằng Escape + khoá scroll nền
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "modal-content bg-[var(--surface)] rounded-lg border border-[var(--border)] w-full max-w-lg mx-4 relative overflow-hidden animate-in fade-in-0",
          className,
        )}
      >
        <button
          onClick={close}
          className="absolute top-2 right-2 rounded-lg p-1 hover:bg-[var(--surface-2)] transition-colors"
          aria-label="Đóng"
        >
          <svg
            className="w-5 h-5 fill-current text-[var(--foreground-muted)]"
            viewBox="0 0 24 24"
          >
            <path d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="p-6">
          <h3 className="text-xl font-medium text-[var(--foreground)] mb-4">
            {title}
          </h3>
          <div className="space-y-4">
            {children}

            {!hideFooter && (
              <div className="flex justify-end space-x-2">
                <button
                  onClick={close}
                  className="w-full py-2 px-4 text-sm font-medium rounded-md hover:bg-[var(--surface-2)] transition-colors text-[var(--text-2)]"
                >
                  {cancelText}
                </button>
                <button
                  onClick={() => {
                    if (onConfirm) onConfirm();
                    else close();
                  }}
                  className="w-full py-2 px-4 text-sm font-medium rounded-md bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] transition-colors"
                >
                  {confirmText}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
