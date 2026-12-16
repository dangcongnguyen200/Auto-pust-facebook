"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

interface ContentItem {
  id: string;
  title: string;
  status: string;
  createdAt: string;
}

export default function CalendarPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["calendar-content"],
    queryFn: async () => {
      const d = await apiClient.get<ContentItem[] | { items: ContentItem[] }>(
        "/content?limit=100",
      );
      return Array.isArray(d) ? { items: d } : d;
    },
  });

  const items = data?.items ?? [];
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = firstDay.getDay();

  const byDay: Record<number, ContentItem[]> = {};
  items.forEach((c) => {
    const d = new Date(c.createdAt);
    if (d.getFullYear() === year && d.getMonth() === month) {
      (byDay[d.getDate()] ??= []).push(c);
    }
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-gray-900">
        Lịch nội dung —{" "}
        {now.toLocaleDateString("vi-VN", { month: "long", year: "numeric" })}
      </h1>

      {isLoading && <p className="text-gray-500">Đang tải...</p>}
      {isError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Không tải được lịch: {error instanceof Error ? error.message : "API lỗi"}.
          Kiểm tra API cổng 3001 đã chạy chưa.{" "}
          <button onClick={() => refetch()} className="underline font-medium">
            Thử lại
          </button>
        </div>
      )}

      <div className="grid grid-cols-7 gap-2">
        {["CN", "T2", "T3", "T4", "T5", "T6", "T7"].map((d) => (
          <div
            key={d}
            className="text-center text-xs font-medium text-gray-500 py-2"
          >
            {d}
          </div>
        ))}
        {Array.from({ length: startOffset }).map((_, i) => (
          <div key={`e-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const dayItems = byDay[day] ?? [];
          const isToday = day === now.getDate();
          return (
            <div
              key={day}
              className={`min-h-[80px] p-2 rounded-lg border text-xs ${
                isToday
                  ? "border-blue-400 bg-blue-50"
                  : "border-gray-200 bg-white"
              }`}
            >
              <span className="text-gray-500">{day}</span>
              {dayItems.map((c) => (
                <a
                  key={c.id}
                  href={`/content/${c.id}`}
                  className="block mt-1 p-1 rounded bg-gray-100 hover:bg-gray-200 truncate"
                >
                  {c.title}
                </a>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
