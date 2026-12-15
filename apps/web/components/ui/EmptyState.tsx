import React from "react";
import { XCircle, Search, LucideDownload, Upload, Image as ImageIcon, Video, CheckCircle, Heart } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon?: React.ComponentType<any>;
  title: string;
  description?: string;
  actionText?: string;
  onAction?: () => void;
  className?: string;
  size?: "sm" | "md" | "lg";
}

/** Empty state component với dark mode support */
export function EmptyState({ icon: Icon, title, description, actionText, onAction, className, size = "md" }: EmptyStateProps) {
  const sizeStyles = {
    sm: "h-32 w-32",
    md: "h-48 w-48",
    lg: "h-64 w-64",
  };

  const defaultIcons: Record<string, React.ComponentType<any>> = {
    default: CheckCircle,
    upload: Upload,
    download: LucideDownload,
    image: ImageIcon,
    video: Video,
    error: XCircle,
    success: CheckCircle,
    like: Heart,
  };

  const IconComponent = Icon || defaultIcons.default;

  const iconSize = {
    sm: "w-6 h-6",
    md: "w-8 h-8",
    lg: "w-12 h-12",
  };

  const titleSize = {
    sm: "text-lg",
    md: "text-xl",
    lg: "text-2xl",
  };

  const padding = {
    sm: "py-6 px-4",
    md: "py-8 px-6",
    lg: "py-12 px-8",
  };

  return (
    <div
      className={cn(
        "text-center rounded-lg bg-[var(--surface-2)]",
        padding[size],
        className,
      )}
    >
      <IconComponent className={cn(iconSize[size], "mx-auto mb-4 text-[var(--warning-500)]")} />
      <h3 className={cn(titleSize[size], "font-medium text-[var(--foreground)] mb-2")}>
        {title}
      </h3>
      {description && <p className="text-sm text-[var(--text-2)] mb-4">{description}</p>}
      {actionText && onAction && (
        <button
          onClick={onAction}
          className="px-4 py-2 rounded-md bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] transition-colors text-sm"
        >
          {actionText}
        </button>
      )}
    </div>
  );
}