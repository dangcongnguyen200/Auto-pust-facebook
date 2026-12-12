"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

interface QualityCheck {
  id: string;
  status: string;
  createdAt: string;
}

interface PublishJob {
  id: string;
  status: string;
  createdAt: string;
}

export default function HistoryPage() {
  const quality = useQuery({
    queryKey: ["quality"],
    queryFn: async () => {
      const d = await apiClient.get<QualityCheck[] | { items: QualityCheck[] }>(
        "/quality/checks",
      );
      return Array.isArray(d) ? { items: d } : d;
    },
  });

  const jobs = useQuery({
    queryKey: ["history-jobs"],
    queryFn: async () => {
      const d = await apiClient.get<PublishJob[] | { items: PublishJob[] }>(
        "/publishing/jobs",
      );
      return Array.isArray(d) ? { items: d } : d;
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">History</h1>

      <section className="bg-white p-6 rounded-xl border border-gray-200">
        <h2 className="text-lg font-semibold mb-3">Quality checks</h2>
        {quality.isLoading && (
          <p className="text-gray-500 text-sm">Đang tải...</p>
        )}
        <ul className="space-y-2">
          {(quality.data?.items ?? []).map((c) => (
            <li
              key={c.id}
              className="flex justify-between p-3 rounded-lg border text-sm"
            >
              <span className="font-mono text-xs">{c.id}</span>
              <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                {c.status}
              </span>
              <span className="text-xs text-gray-400">
                {c.createdAt
                  ? new Date(c.createdAt).toLocaleString("vi-VN")
                  : ""}
              </span>
            </li>
          ))}
        </ul>
        {!quality.isLoading && (quality.data?.items ?? []).length === 0 && (
          <p className="text-gray-500 text-sm">Không có dữ liệu.</p>
        )}
      </section>

      <section className="bg-white p-6 rounded-xl border border-gray-200">
        <h2 className="text-lg font-semibold mb-3">Publishing jobs</h2>
        {jobs.isLoading && <p className="text-gray-500 text-sm">Đang tải...</p>}
        <ul className="space-y-2">
          {(jobs.data?.items ?? []).map((j) => (
            <li
              key={j.id}
              className="flex justify-between p-3 rounded-lg border text-sm"
            >
              <span className="font-mono text-xs">{j.id}</span>
              <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                {j.status}
              </span>
              <span className="text-xs text-gray-400">
                {j.createdAt
                  ? new Date(j.createdAt).toLocaleString("vi-VN")
                  : ""}
              </span>
            </li>
          ))}
        </ul>
        {!jobs.isLoading && (jobs.data?.items ?? []).length === 0 && (
          <p className="text-gray-500 text-sm">Không có dữ liệu.</p>
        )}
      </section>
    </div>
  );
}
