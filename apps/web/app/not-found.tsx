"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import Link from "next/link";

const NotFoundPage = () => {
  const router = useRouter();

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--surface)]">
      <main role="main" className="text-center">
        <h1 className="text-5xl font-bold text-[var(--error)] mb-4">404 — Không tìm thấy trang</h1>
        <p className="text-[var(--text-2)] mb-6 max-w-xl mx-auto">
          Đường link bạn truy cập không tồn tại hoặc đã bị xóa.
        </p>

        <div className="flex gap-4 justify-center">
          <Link
            href="/"
            className="px-6 py-3 rounded-md bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] transition-colors"
            aria-label="Về trang chủ"
          >
            Trang chủ
          </Link>
          <Button
            onClick={() => router.back()}
            variant="outline"
            aria-label="Quay lại"
          >
            Quay lại
          </Button>
        </div>
      </main>
    </div>
  );
};

export default NotFoundPage;