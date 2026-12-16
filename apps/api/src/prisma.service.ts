import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    // Kết nối database khi module khởi tạo; DB (Docker) có thể lên chậm hơn
    // API nên thử lại thay vì chết ngay ở lần đầu (P1001).
    const maxAttempts = 15;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await (this as any).$connect();
        console.log('✅ Prisma connected to PostgreSQL');
        return;
      } catch (err) {
        if (attempt === maxAttempts) throw err;
        console.warn(
          `⏳ Chưa nối được PostgreSQL (lần ${attempt}/${maxAttempts}), thử lại sau 2 giây… Hãy chắc chắn đã chạy: docker compose up -d`,
        );
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  }

  async onModuleDestroy() {
    // Ngắt kết nối khi module bị hủy
    await (this as any).$disconnect();
    console.log('✅ Prisma disconnected from PostgreSQL');
  }
}