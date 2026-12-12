import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { UpdateGeneralDto, UpdateBrandDto, UpdateAiDto } from './settings.dto';
import { resolveAiConfigFromEnv } from '@ama/ai-engine';
import { maskSecret } from '@ama/shared';

@Injectable()
export class SettingsService {
  private get aiConfig() {
    const env = resolveAiConfigFromEnv();
    return {
      provider: env.provider,
      model: env.model ?? 'gpt-4o-mini',
      hasApiKey: Boolean(env.apiKey),
      apiKeyMasked: maskSecret(env.apiKey),
    };
  }

  constructor(private readonly prisma: PrismaService) {}

  private async getOrg(organizationId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      include: { brands: true },
    });
    if (!org) throw new NotFoundException('Không tìm thấy organization');
    return org;
  }

  async getGeneral(organizationId: string) {
    const org = await this.getOrg(organizationId);
    const settings = (org.settings ?? {}) as Record<string, unknown>;
    return {
      id: org.id,
      name: org.name,
      timezone: (settings['timezone'] as string) ?? 'Asia/Ho_Chi_Minh',
      language: (settings['language'] as string) ?? 'vi',
      approvalRequired: Boolean(settings['approvalRequired']),
      createdAt: org.createdAt,
    };
  }

  async updateGeneral(
    organizationId: string,
    dto: UpdateGeneralDto & {
      timezone?: string;
      language?: string;
      approvalRequired?: boolean;
    },
  ) {
    const org = await this.getOrg(organizationId);
    const prev = (org.settings ?? {}) as Record<string, unknown>;
    const nextSettings = {
      ...prev,
      ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
      ...(dto.language !== undefined ? { language: dto.language } : {}),
      ...(dto.approvalRequired !== undefined
        ? { approvalRequired: dto.approvalRequired }
        : {}),
    };
    const updated = await this.prisma.organization.update({
      where: { id: organizationId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        settings: nextSettings as object,
      },
    });
    return {
      id: updated.id,
      name: updated.name,
      timezone: (nextSettings['timezone'] as string) ?? 'Asia/Ho_Chi_Minh',
      language: (nextSettings['language'] as string) ?? 'vi',
      approvalRequired: Boolean(nextSettings['approvalRequired']),
    };
  }

  async getBrand(organizationId: string) {
    const org = await this.getOrg(organizationId);
    let brand = org.brands[0];
    if (!brand) {
      brand = await this.prisma.brand.create({
        data: {
          organizationId,
          name: org.name,
          voiceConfig: { tone: 'professional', language: 'vi' } as object,
        },
      });
    }
    return brand;
  }

  async updateBrand(organizationId: string, dto: UpdateBrandDto) {
    const brand = await this.getBrand(organizationId);
    return this.prisma.brand.update({
      where: { id: brand.id },
      data: {
        name: dto.name,
        voiceConfig: (dto.voiceConfig ?? {}) as object,
      },
    });
  }

  getAi() {
    return this.aiConfig;
  }

  updateAi(_organizationId: string, _dto: UpdateAiDto) {
    return {
      ...this.aiConfig,
      message:
        'Bạn có thể thêm API Key trực tiếp trong trang API Management (/api-management) hoặc qua biến môi trường trong .env.',
    };
  }
}
