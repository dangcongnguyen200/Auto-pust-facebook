import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class BrandService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(organizationId: string) {
    return this.prisma.brand.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { contents: true, campaigns: true, mediaAssets: true } },
      },
    });
  }

  async detail(organizationId: string, id: string) {
    const brand = await this.prisma.brand.findFirst({
      where: { id, organizationId },
      include: {
        _count: { select: { contents: true, campaigns: true, mediaAssets: true } },
      },
    });
    if (!brand) throw new NotFoundException('Không tìm thấy thương hiệu');
    return brand;
  }

  async create(
    organizationId: string,
    userId: string,
    dto: {
      name: string;
      description?: string;
      website?: string;
      industry?: string;
      logoUrl?: string;
      colors?: Record<string, unknown>;
      targetAudience?: string;
      hashtagRules?: string;
      ctaRules?: string;
      guidelines?: string;
      voiceConfig?: Record<string, unknown>;
    },
  ) {
    if (!dto.name?.trim()) {
      throw new BadRequestException('Tên thương hiệu không được để trống');
    }
    const created = await this.prisma.brand.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        website: dto.website?.trim() || null,
        industry: dto.industry?.trim() || null,
        logoUrl: dto.logoUrl?.trim() || null,
        colors: (dto.colors ?? {}) as object,
        targetAudience: dto.targetAudience?.trim() || null,
        hashtagRules: dto.hashtagRules?.trim() || null,
        ctaRules: dto.ctaRules?.trim() || null,
        guidelines: dto.guidelines?.trim() || null,
        voiceConfig: (dto.voiceConfig ?? { tone: 'professional', language: 'vi' }) as object,
      },
    });
    await this.audit.log({
      organizationId,
      userId,
      action: 'BRAND_CREATED',
      target: `brand:${created.id}`,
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
    const fields = [
      'name',
      'description',
      'website',
      'industry',
      'logoUrl',
      'colors',
      'targetAudience',
      'hashtagRules',
      'ctaRules',
      'guidelines',
      'voiceConfig',
    ];
    for (const f of fields) {
      if (dto[f] !== undefined) data[f] = dto[f];
    }
    const updated = await this.prisma.brand.update({ where: { id }, data });
    await this.audit.log({
      organizationId,
      userId,
      action: 'BRAND_UPDATED',
      target: `brand:${id}`,
    });
    return updated;
  }

  async remove(organizationId: string, userId: string, id: string) {
    await this.detail(organizationId, id);
    await this.prisma.brand.delete({ where: { id } });
    await this.audit.log({
      organizationId,
      userId,
      action: 'BRAND_DELETED',
      target: `brand:${id}`,
    });
    return { success: true };
  }
}
