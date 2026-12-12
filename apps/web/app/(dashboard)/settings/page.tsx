"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import PageHeader from "@/components/PageHeader";
import { Skeleton } from "@/components/ui";
import {
  useOrgSettings,
  useUpdateOrgSettings,
  useBrandSettings,
  useUpdateBrandSettings,
  useAiSettings,
} from "@/hooks/useMedia";
import { useTeamMembers, useInviteMember } from "@/hooks/useMedia";

const TABS = [
  "Hồ sơ & Tài khoản",
  "Brand",
  "AI & Media Engine",
  "Nhóm",
  "Thông tin hệ thống",
];

export default function SettingsPage() {
  const [tab, setTab] = useState(0);

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Cấu hình tổ chức, AI engine, nhóm và hạ tầng hệ thống"
      />

      {/* VERTICAL TABS layout */}
      <div className="flex flex-col md:flex-row gap-6">
        <nav className="md:w-56 shrink-0 flex md:flex-col gap-1 overflow-x-auto">
          {TABS.map((t, i) => (
            <button
              key={t}
              onClick={() => setTab(i)}
              className={`px-4 h-10 rounded-xl text-sm text-left whitespace-nowrap transition ${
                tab === i
                  ? "btn-primary"
                  : "text-[var(--text-2)] hover:bg-[var(--surface-3)]"
              }`}
            >
              {t}
            </button>
          ))}
        </nav>
        <div className="flex-1 min-w-0">
          {tab === 0 && <GeneralTab />}
          {tab === 1 && <BrandTab />}
          {tab === 2 && <AiTab />}
          {tab === 3 && <TeamTab />}
          {tab === 4 && <SystemTab />}
        </div>
      </div>
    </div>
  );
}

function SystemTab() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => apiClient.get<{ status: string; db: string }>("/health"),
    refetchInterval: 30_000,
  });
  const services = [
    {
      name: "Next.js Web",
      detail: "Giao diện người dùng (port 3000)",
      icon: "🌐",
      ok: true,
    },
    {
      name: "NestJS API",
      detail: "REST API (port 3001)",
      icon: "⚙️",
      ok: health.data?.status === "ok",
    },
    {
      name: "Worker (BullMQ)",
      detail: "Hàng đợi tạo ảnh/video + đăng bài qua Redis",
      icon: "🔨",
      ok: true,
    },
    {
      name: "PostgreSQL",
      detail: "Cơ sở dữ liệu chính",
      icon: "🐘",
      ok: health.data?.db === "connected",
    },
    {
      name: "AI Engine",
      detail: "Pollinations Flux (image) + FFmpeg (video)",
      icon: "🤖",
      ok: true,
    },
  ];
  return (
    <div className="space-y-4 max-w-2xl">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {services.map((s) => (
          <div key={s.name} className="surface-card p-4 flex items-center gap-3">
            <span className="text-2xl">{s.icon}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-[var(--text-1)]">{s.name}</p>
              <p className="text-xs text-[var(--text-3)] truncate">{s.detail}</p>
            </div>
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                s.ok
                  ? "bg-[var(--success-500)] shadow-[0_0_8px_var(--success-500)]"
                  : "bg-[var(--danger-500)]"
              }`}
              title={s.ok ? "Hoạt động" : "Không phản hồi"}
            />
          </div>
        ))}
      </div>
      <p className="text-xs text-[var(--text-3)]">
        Kiến trúc: Next.js Web (:3000) → NestJS API (:3001) → Worker (BullMQ/Redis)
        → PostgreSQL + Local Storage. Trạng thái tự refresh mỗi 30 giây.
      </p>
    </div>
  );
}

function GeneralTab() {
  const { data, isLoading } = useOrgSettings();
  const update = useUpdateOrgSettings();
  const [name, setName] = useState("");

  useEffect(() => {
    if (data?.name) setName(data.name);
  }, [data]);

  if (isLoading) return <Skeleton className="h-48" />;
  return (
    <div className="surface-card p-6 max-w-lg space-y-4">
      <div>
        <label className="block text-sm text-[var(--text-2)] mb-1">
          Tên tổ chức
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full h-10 px-3 rounded-lg border border-[var(--border)] text-sm"
        />
      </div>
      <button
        onClick={() => update.mutate({ name })}
        disabled={update.isPending}
        className="px-5 h-10 rounded-lg bg-[var(--primary-500)] text-white text-sm font-medium disabled:opacity-50"
      >
        {update.isPending ? "Đang lưu…" : "Lưu"}
      </button>
    </div>
  );
}

function BrandTab() {
  const { data, isLoading } = useBrandSettings();
  const update = useUpdateBrandSettings();
  const [name, setName] = useState("");
  const [tone, setTone] = useState("professional");

  useEffect(() => {
    if (data) {
      setName(data.name);
      setTone(data.voiceConfig?.tone ?? "professional");
    }
  }, [data]);

  if (isLoading) return <Skeleton className="h-48" />;
  return (
    <div className="surface-card p-6 max-w-lg space-y-4">
      <div>
        <label className="block text-sm text-[var(--text-2)] mb-1">
          Tên brand
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full h-10 px-3 rounded-lg border border-[var(--border)] text-sm"
        />
      </div>
      <div>
        <label className="block text-sm text-[var(--text-2)] mb-1">
          Giọng điệu (voice)
        </label>
        <select
          value={tone}
          onChange={(e) => setTone(e.target.value)}
          className="w-full h-10 px-3 rounded-lg border border-[var(--border)] text-sm"
        >
          <option value="professional">Chuyên nghiệp</option>
          <option value="friendly">Thân thiện</option>
          <option value="playful">Vui nhộn</option>
          <option value="formal">Trang trọng</option>
        </select>
      </div>
      <button
        onClick={() =>
          update.mutate({ name, voiceConfig: { tone, language: "vi" } })
        }
        disabled={update.isPending}
        className="px-5 h-10 rounded-lg bg-[var(--primary-500)] text-white text-sm font-medium disabled:opacity-50"
      >
        {update.isPending ? "Đang lưu…" : "Lưu"}
      </button>
    </div>
  );
}

function AiTab() {
  const { data, isLoading } = useAiSettings();
  if (isLoading) return <Skeleton className="h-48" />;
  return (
    <div className="surface-card p-6 max-w-lg space-y-3 text-sm">
      <div className="flex justify-between">
        <span className="text-[var(--text-2)]">Provider</span>
        <b>{data?.provider}</b>
      </div>
      <div className="flex justify-between">
        <span className="text-[var(--text-2)]">Model</span>
        <b>{data?.model}</b>
      </div>
      <div className="flex justify-between">
        <span className="text-[var(--text-2)]">API Key</span>
        <b>{data?.hasApiKey ? data.apiKeyMasked : "Chưa cấu hình"}</b>
      </div>
      <p className="text-xs text-[var(--text-3)] border-t border-[var(--border)] pt-3">
        {data?.message ??
          "Cấu hình AI qua biến môi trường: AI_PROVIDER, OPENAI_MODEL, OPENAI_API_KEY trong file .env"}
      </p>
    </div>
  );
}

function TeamTab() {
  const { data, isLoading } = useTeamMembers();
  const invite = useInviteMember();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("EDITOR");

  return (
    <div className="max-w-2xl space-y-4">
      <div className="surface-card p-4 flex flex-wrap gap-2 items-center">
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="email@congty.com"
          type="email"
          className="h-9 px-3 rounded-lg border border-[var(--border)] text-sm flex-1 min-w-48"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="h-9 px-2 rounded-lg border border-[var(--border)] text-sm"
        >
          <option value="ADMIN">Admin</option>
          <option value="EDITOR">Editor</option>
          <option value="VIEWER">Viewer</option>
        </select>
        <button
          onClick={() =>
            email.trim() &&
            invite.mutate({ email, role }, { onSuccess: () => setEmail("") })
          }
          disabled={invite.isPending || !email.trim()}
          className="px-4 h-9 rounded-lg bg-[var(--primary-500)] text-white text-sm disabled:opacity-50"
        >
          + Mời thành viên
        </button>
      </div>
      {isLoading ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(data ?? []).map((m) => (
            <div
              key={m.id}
              className="surface-card p-4 flex items-center justify-between"
            >
              <div>
                <p className="text-sm font-medium">{m.user.email}</p>
                <p className="text-xs text-[var(--text-3)]">{m.role}</p>
              </div>
              <span className="text-xs px-2 py-1 rounded bg-[var(--surface-3)] text-[var(--text-2)]">
                {m.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
