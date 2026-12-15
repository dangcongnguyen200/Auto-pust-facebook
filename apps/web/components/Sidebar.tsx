"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  FileText,
  Image,
  Clapperboard,
  Users,
  Calendar,
  History,
  BarChart3,
  Plug,
  Bell,
  Key,
  Monitor,
  Settings,
  Target,
  Tag,
  FolderOpen,
  ImageMinus,
  ImagePlus,
  Send,
  Zap,
  ShieldCheck,
  LayoutList,
} from "lucide-react";

const ICON_MAP: Record<string, React.ElementType> = {
  "🏠": LayoutDashboard,
  "📝": FileText,
  "🖼️": Image,
  "🎬": Clapperboard,
  "📽️": ImageMinus,
  "🎞️": ImagePlus,
  "🗂️": FolderOpen,
  "🚀": Send,
  "📅": Calendar,
  "🕘": History,
  "📊": BarChart3,
  "🔌": Plug,
  "👥": Users,
  "🔔": Bell,
  "🔑": Key,
  "📡": Monitor,
  "⚙️": Settings,
  "🎯": Target,
  "🏷️": Tag,
  "⚡": Zap,
  "✅": ShieldCheck,
  "📋": LayoutList,
};

const hrefToIcon = (href: string) =>
  MENU_GROUPS.flatMap((g) => g.items).find((i) => i.href === href)?.icon;

/** Icon cho 1 href (dùng chung cho Sidebar / BottomNav) */
export const NavIcon = ({ href }: { href: string }) => {
  const key = hrefToIcon(href);
  const Icon = key ? ICON_MAP[key] : undefined;
  if (Icon) return <Icon className="w-[18px] h-[18px]" aria-hidden />;
  return <span aria-hidden>{key ?? "•"}</span>;
};

const MENU_GROUPS: {
  label: string;
  items: { href: string; label: string; icon: string }[];
}[] = [
  {
    label: "Workspace",
    items: [{ href: "/", label: "Dashboard", icon: "🏠" }],
  },
  {
    label: "AI Creative Studio",
    items: [
      { href: "/content", label: "Content Studio", icon: "📝" },
      { href: "/image-studio", label: "Image Studio", icon: "🖼️" },
      { href: "/video-studio", label: "Video Studio", icon: "🎬" },
      { href: "/image-to-video", label: "Image to Video", icon: "📽️" },
      { href: "/video-to-image", label: "Video to Image", icon: "🎞️" },
      { href: "/media-library", label: "Media Library", icon: "🗂️" },
    ],
  },
  {
    label: "Publishing",
    items: [
      { href: "/publishing", label: "Publishing", icon: "🚀" },
      { href: "/calendar", label: "Calendar", icon: "📅" },
      { href: "/approvals", label: "Approvals", icon: "✅" },
      { href: "/history", label: "History", icon: "🕘" },
    ],
  },
  {
    label: "Marketing",
    items: [
      { href: "/campaigns", label: "Campaigns", icon: "🎯" },
      { href: "/brands", label: "Brands", icon: "🏷️" },
      { href: "/automation", label: "Automation", icon: "⚡" },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/connections", label: "Connections", icon: "🔌" },
      { href: "/team", label: "Team & Roles", icon: "👥" },
      { href: "/notifications", label: "Notifications", icon: "🔔" },
      { href: "/api-management", label: "API Management", icon: "🔑" },
      { href: "/monitoring", label: "System Monitoring", icon: "📡" },
      { href: "/settings", label: "Settings", icon: "⚙️" },
    ],
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ama_sidebar_collapsed");
      if (saved === "1") setCollapsed(true);
    } catch {
      // ignore
    }
  }, []);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("ama_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <aside
      className={`hidden md:flex flex-col shrink-0 border-r border-[var(--border)] transition-all duration-300 ${
        collapsed ? "w-20" : "w-64"
      } bg-[var(--surface)]`}
    >
      {/* Brand */}
      <div className="h-16 flex items-center gap-3 px-5 border-b border-[var(--border)] bg-[var(--surface-secondary)]">
        <div className="w-10 h-10 rounded-xl bg-[var(--primary)] text-white grid place-items-center font-bold shrink-0 flex-shrink-0">
          A
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <span className="font-semibold text-[var(--foreground)] truncate block leading-tight">
              AMA Publishing
            </span>
            <span className="text-[10px] text-[var(--foreground-muted)] font-semibold uppercase tracking-wider">
              Enterprise 6.0
            </span>
          </div>
        )}
        {collapsed && (
          <button
            type="button"
            onClick={toggleCollapse}
            className="ml-auto p-2 rounded-lg hover:bg-[var(--border)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors"
            aria-label="Mở rộng sidebar"
          >
            <span className="sr-only">Mở rộng</span>
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18h6l-3 3 -3-3h-6z" /><path d="M21 9v6l-3-3 3-3v6z" /></svg>
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 flex flex-col gap-1 p-3 overflow-y-auto" aria-label="Main navigation">
        {MENU_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-4 mb-2 text-[10px] font-semibold uppercase tracking-widest text-[var(--foreground-muted)]">
                {group.label}
              </p>
            )}
            {!collapsed && <div className="mx-4 mb-1 h-[1px] bg-[var(--border)]" />}
            <div className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm transition-all duration-200 ${
                      active
                        ? "bg-[oklch(0.60_0.22_275/0.15)] text-[var(--primary-600)] font-semibold"
                        : "text-[var(--text-2)] hover:bg-[var(--surface-3)] hover:text-[var(--text-1)]"
                    } ${collapsed ? "justify-center" : ""}`}
                  >
                    <span className="shrink-0 grid place-items-center">
                      <NavIcon href={item.href} />
                    </span>
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Collapse toggle */}
      <button
        type="button"
        onClick={toggleCollapse}
        aria-label={collapsed ? "Mở rộng sidebar" : "Thu gọn sidebar"}
        className="h-10 border-t border-[var(--border)] text-[var(--text-3)] hover:bg-[var(--surface-3)] text-sm flex items-center justify-center gap-2"
      >
        {collapsed ? "»" : "« Thu gọn"}
      </button>
    </aside>
  );
}
