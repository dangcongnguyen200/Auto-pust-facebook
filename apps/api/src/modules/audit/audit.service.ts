import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    organizationId?: string;
    userId?: string;
    action: string;
    target: string;
    metadata?: Record<string, unknown>;
  }) {
    try {
      return await this.prisma.auditLog.create({
        data: {
          organizationId: params.organizationId ?? null,
          userId: params.userId ?? null,
          action: params.action,
          target: params.target,
          metadata: (params.metadata ?? {}) as object,
        },
      });
    } catch {
      // Audit logging should never crash business flows
      return null;
    }
  }

  async list(
    organizationId: string,
    params: { page?: number; limit?: number; action?: string; search?: string },
  ) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 30, 1), 100);
    const where: Record<string, unknown> = { organizationId };
    if (params.action) where['action'] = params.action;
    if (params.search) {
      where['OR'] = [
        { action: { contains: params.search, mode: 'insensitive' } },
        { target: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { id: true, email: true, role: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { items, total, page, limit };
  }
}
