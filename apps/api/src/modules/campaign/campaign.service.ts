import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class CampaignService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(organizationId: string, status?: string) {
    const where: Record<string, unknown> = { organizationId };
    if (status) where['status'] = status;
    return this.prisma.campaign.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        brand: { select: { id: true, name: true } },
        _count: { select: { contents: true } },
      },
    });
  }

  async detail(organizationId: string, id: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id, organizationId },
      include: {
        brand: true,
        contents: {
          orderBy: { createdAt: 'desc' },
          include: {
            _count: { select: { publishingJobs: true, mediaUsages: true } },
          },
        },
      },
    });
    if (!campaign) throw new NotFoundException('Không tìm thấy chiến dịch');
    return campaign;
  }

  async create(
    organizationId: string,
    userId: string,
    dto: {
      name: string;
      brandId?: string;
      description?: string;
      objective?: string;
      targetAudience?: string;
      startDate?: string;
      endDate?: string;
      budget?: number;
      status?: string;
    },
  ) {
    if (!dto.name?.trim()) {
      throw new BadRequestException('Tên chiến dịch không được để trống');
    }
    const created = await this.prisma.campaign.create({
      data: {
        organizationId,
        brandId: dto.brandId || null,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        objective: dto.objective?.trim() || null,
        targetAudience: dto.targetAudience?.trim() || null,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        budget: dto.budget !== undefined ? Number(dto.budget) : null,
        status: (dto.status as never) ?? 'DRAFT',
      },
      include: { brand: { select: { id: true, name: true } } },
    });
    await this.audit.log({
      organizationId,
      userId,
      action: 'CAMPAIGN_CREATED',
      target: `campaign:${created.id}`,
      metadata: { name: created.name },
    });
    return created;
  }

  async update(
    organizationId: string,
    userId: string,
    id: string,
    dto: Record<string, unknown>,
  ) {
    await this.detail(organizationId, id);
    const data: Record<string, unknown> = {};
    for (const k of ['name', 'description', 'objective', 'targetAudience', 'status', 'brandId']) {
      if (dto[k] !== undefined) data[k] = dto[k] || null;
    }
    if (dto['budget'] !== undefined) {
      data['budget'] = dto['budget'] === null || dto['budget'] === '' ? null : Number(dto['budget']);
    }
    if (dto['startDate'] !== undefined) {
      data['startDate'] = dto['startDate'] ? new Date(String(dto['startDate'])) : null;
    }
    if (dto['endDate'] !== undefined) {
      data['endDate'] = dto['endDate'] ? new Date(String(dto['endDate'])) : null;
    }
    const updated = await this.prisma.campaign.update({
      where: { id },
      data,
      include: { brand: { select: { id: true, name: true } } },
    });
    await this.audit.log({
      organizationId,
      userId,
      action: 'CAMPAIGN_UPDATED',
      target: `campaign:${id}`,
    });
    return updated;
  }

  async remove(organizationId: string, userId: string, id: string) {
    await this.detail(organizationId, id);
    await this.prisma.campaign.delete({ where: { id } });
    await this.audit.log({
      organizationId,
      userId,
      action: 'CAMPAIGN_DELETED',
      target: `campaign:${id}`,
    });
    return { success: true };
  }
}
