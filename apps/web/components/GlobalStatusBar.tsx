"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

interface SystemHealthResponse {
  status: string;
  services: {
    api: { status: string };
    database: { status: string };
    redis: { status: string };
    worker: { status: string };
    storage: { status: string };
    ai: { status: string; provider: string };
  };
  queues: {
    totalWaiting: number;
    totalActive: number;
    totalFailed: number;
  };
}

function dotColor(status?: string) {
  if (status === "healthy") return "bg-[var(--success-500)]";
  if (status === "mock" || status === "not_configured")
    return "bg-[var(--warning-500)]";
  if (status === "offline" || status === "error")
    return "bg-[var(--danger-500)]";
  return "bg-[var(--text-3)]";
}

export default function GlobalStatusBar() {
  const [time, setTime] = useState("");
  const health = useQuery({
    queryKey: ["system-health"],
    queryFn: () => apiClient.get<SystemHealthResponse>("/health/system"),
    refetchInterval: 20_000,
  });

  useEffect(() => {
    const tick = () =>
      setTime(
        new Date().toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  const svc = health.data?.services;
  const q = health.data?.queues;
  const activeCount = (q?.totalWaiting ?? 0) + (q?.totalActive ?? 0);

  const items = [
    { name: "API", status: health.isError ? "error" : svc?.api?.status ?? "unknown" },
    { name: "DB", status: svc?.database?.status ?? "unknown" },
    { name: "Redis", status: svc?.redis?.status ?? "unknown" },
    { name: "Worker", status: svc?.worker?.status ?? "unknown" },
    { name: "AI", status: svc?.ai?.status ?? "unknown" },
  ];

  return (
    <footer className="h-7 shrink-0 bg-[var(--surface)] border-t border-[var(--border)] px-4 flex items-center justify-between text-[11px] text-[var(--text-3)]">
      <Link href="/monitoring" className="flex items-center gap-3 hover:text-[var(--text-2)]">
        {items.map((s) => (
          <span
            key={s.name}
            title={`${s.name}: ${s.status}`}
            className="flex items-center gap-1.5"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${dotColor(s.status)}`}
              aria-hidden
            />
            {s.name}
          </span>
        ))}
        <span className="hidden sm:flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              (q?.totalFailed ?? 0) > 0
                ? "bg-[var(--danger-500)]"
                : activeCount > 0
                  ? "bg-[var(--primary-500)]"
                  : "bg-[var(--success-500)]"
            }`}
            aria-hidden
          />
          Queue: {activeCount}
          {(q?.totalFailed ?? 0) > 0 ? ` (${q?.totalFailed} failed)` : ""}
        </span>
      </Link>
      <span>{time && `Enterprise v6.0 · ${time}`}</span>
    </footer>
  );
}
