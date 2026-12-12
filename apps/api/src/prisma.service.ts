import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    // Kết nối database khi module khởi tạo
    await (this as any).$connect();
    console.log('✅ Prisma connected to PostgreSQL');
  }

  async onModuleDestroy() {
    // Ngắt kết nối khi module bị hủy
    await (this as any).$disconnect();
    console.log('✅ Prisma disconnected from PostgreSQL');
  }
}