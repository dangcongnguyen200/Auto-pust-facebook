"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { apiClient } from "@/lib/api-client";

const QUICK_ROUTES = [
  { label: "Dashboard", href: "/" },
  { label: "Content Studio", href: "/content" },
  { label: "Tạo bài viết", href: "/content/new" },
  { label: "Image Studio", href: "/image-studio" },
  { label: "Video Studio", href: "/video-studio" },
  { label: "Image to Video", href: "/image-to-video" },
  { label: "Video to Image", href: "/video-to-image" },
  { label: "Media Library", href: "/media-library" },
  { label: "Campaigns", href: "/campaigns" },
  { label: "Brands", href: "/brands" },
  { label: "Automation Center", href: "/automation" },
  { label: "Publishing", href: "/publishing" },
  { label: "Calendar", href: "/calendar" },
  { label: "Approvals", href: "/approvals" },
  { label: "Analytics", href: "/analytics" },
  { label: "Connections", href: "/connections" },
  { label: "Team & Roles", href: "/team" },
  { label: "API Management", href: "/api-management" },
  { label: "System Monitoring", href: "/monitoring" },
  { label: "Settings", href: "/settings" },
];

function Breadcrumb({ pathname }: { pathname: string }) {
  const parts = pathname.split("/").filter(Boolean);
  return (
    <nav
      aria-label="Breadcrumb"
      className="hidden sm:flex items-center gap-1 text-sm text-[var(--text-3)]"
    >
      <Link href="/" className="hover:text-[var(--text-1)]">
        Home
      </Link>
      {parts.map((p, i) => (
        <span key={i} className="flex items-center gap-1">
          <span className="text-[var(--border)]">/</span>
          <span
            className={
              i === parts.length - 1 ? "text-[var(--text-1)] font-medium" : ""
            }
          >
            {p}
          </span>
        </span>
      ))}
    </nav>
  );
}

export default function Topbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [searchText, setSearchText] = useState("");
  const [showSearch, setShowSearch] = useState(false);

  // Command palette Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowSearch(true);
        const input = document.querySelector<HTMLInputElement>(
          'input[placeholder="Đi tới trang hoặc tìm nhanh… (Enter)"]',
        );
        input?.focus();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  const unread = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: () => apiClient.get<{ count: number }>("/notifications/unread-count"),
    refetchInterval: 30_000,
    enabled: Boolean(user),
  });

  const filteredRoutes = searchText.trim()
    ? QUICK_ROUTES.filter((r) =>
        r.label.toLowerCase().includes(searchText.toLowerCase()),
      )
    : [];

  const unreadCount = unread.data?.count ?? 0;
  const email = user?.email ?? "—";
  const initial = email && email !== "—" ? email[0].toUpperCase() : "A";

  return (
    <header className="h-16 shrink-0 glass-strong border-b border-[var(--border)] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
      {/* Breadcrumb */}
      <div className="flex items-center gap-4 min-w-0">
        <Link
          href="/"
          className="md:hidden font-semibold text-[var(--text-1)] truncate"
        >
          AMA Publishing
        </Link>
        <Breadcrumb pathname={pathname} />
      </div>

      {/* Quick Search */}
      <div className="hidden lg:flex flex-1 max-w-md relative">
        <input
          type="search"
          value={searchText}
          onFocus={() => setShowSearch(true)}
          onBlur={() => setTimeout(() => setShowSearch(false), 180)}
          onChange={(e) => setSearchText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && filteredRoutes.length > 0) {
              router.push(filteredRoutes[0].href);
              setSearchText("");
              setShowSearch(false);
            }
          }}
          placeholder="Đi tới trang hoặc tìm nhanh… (Enter)"
          aria-label="Tìm kiếm điều hướng nhanh"
          className="w-full h-9 px-3 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-sm placeholder:text-[var(--text-3)] focus:border-[var(--primary-400)]"
        />
        {showSearch && filteredRoutes.length > 0 && (
          <div className="absolute top-10 inset-x-0 glass-strong rounded-xl border border-[var(--border)] shadow-xl py-1 z-50">
            {filteredRoutes.slice(0, 6).map((r) => (
              <button
                key={r.href}
                type="button"
                onMouseDown={() => {
                  router.push(r.href);
                  setSearchText("");
                }}
                className="w-full text-left px-3 py-2 text-sm text-[var(--text-2)] hover:bg-[var(--surface-3)] hover:text-[var(--text-1)] flex justify-between"
              >
                <span>{r.label}</span>
                <span className="text-xs text-[var(--text-3)]">{r.href}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: notification + user */}
      <div className="flex items-center gap-2">
        <Link
          href="/notifications"
          aria-label="Thông báo"
          className="relative w-9 h-9 grid place-items-center rounded-lg hover:bg-[var(--surface-3)] text-lg"
        >
          🔔
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--danger-500)] text-white text-[10px] font-bold grid place-items-center">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Link>
        <div className="flex items-center gap-2 pl-2 border-l border-[var(--border)]">
          <span className="w-8 h-8 rounded-full bg-[var(--primary-500)] text-white grid place-items-center text-sm font-bold shrink-0">
            {initial}
          </span>
          <div className="hidden sm:block leading-tight">
            <p className="text-xs font-medium text-[var(--text-1)] max-w-[160px] truncate">
              {email}
            </p>
            {user?.role && (
              <p className="text-[10px] text-[var(--text-3)] uppercase">
                {user.role}
              </p>
            )}
          </div>
          {user && (
            <button
              type="button"
              onClick={logout}
              title="Đăng xuất"
              className="ml-1 px-2.5 h-8 rounded-lg border border-[var(--border)] text-xs text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-3)]"
            >
              Thoát
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
