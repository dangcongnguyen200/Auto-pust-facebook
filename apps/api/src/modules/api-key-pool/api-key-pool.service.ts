import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { encryptSecret, decryptSecret, maskSecret } from '@ama/shared';
import { createAiProvider } from '@ama/ai-engine';

@Injectable()
export class ApiKeyPoolService {
  private readonly logger = new Logger(ApiKeyPoolService.name);

  constructor(private readonly prisma: PrismaService) {}

  private sanitize<T extends { keyValue: string }>(row: T) {
    const { keyValue, ...rest } = row;
    return {
      ...rest,
      keyMasked: maskSecret(keyValue),
      hasKey: Boolean(keyValue),
    };
  }

  async list(organizationId: string) {
    const rows = await this.prisma.apiKeyPool.findMany({
      where: {
        OR: [{ organizationId }, { organizationId: null }],
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((r) => this.sanitize(r));
  }

  async create(
    organizationId: string,
    dto: {
      provider: string;
      keyValue: string;
      label?: string;
      model?: string;
      baseUrl?: string;
      priority?: number;
      note?: string;
    },
  ) {
    if (!dto.provider?.trim() || !dto.keyValue?.trim()) {
      throw new BadRequestException('Provider và API Key không được để trống');
    }
    const encrypted = encryptSecret(dto.keyValue.trim());
    const created = await this.prisma.apiKeyPool.create({
      data: {
        organizationId,
        provider: dto.provider.trim().toLowerCase(),
        keyValue: encrypted,
        label: dto.label?.trim() || null,
        model: dto.model?.trim() || null,
        baseUrl: dto.baseUrl?.trim() || null,
        priority: dto.priority ?? 0,
        note: dto.note?.trim() || null,
        status: 'ACTIVE',
      },
    });
    return this.sanitize(created);
  }

  async update(
    organizationId: string,
    id: string,
    dto: {
      label?: string;
      model?: string;
      baseUrl?: string;
      status?: string;
      priority?: number;
      note?: string;
      keyValue?: string;
    },
  ) {
    const existing = await this.prisma.apiKeyPool.findFirst({
      where: { id, OR: [{ organizationId }, { organizationId: null }] },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy API Key');
    const data: Record<string, unknown> = {};
    if (dto.label !== undefined) data['label'] = dto.label;
    if (dto.model !== undefined) data['model'] = dto.model;
    if (dto.baseUrl !== undefined) data['baseUrl'] = dto.baseUrl;
    if (dto.status !== undefined) data['status'] = dto.status;
    if (dto.priority !== undefined) data['priority'] = dto.priority;
    if (dto.note !== undefined) data['note'] = dto.note;
    if (dto.keyValue && dto.keyValue.trim()) {
      data['keyValue'] = encryptSecret(dto.keyValue.trim());
    }
    const updated = await this.prisma.apiKeyPool.update({
      where: { id },
      data,
    });
    return this.sanitize(updated);
  }

  async remove(organizationId: string, id: string) {
    const existing = await this.prisma.apiKeyPool.findFirst({
      where: { id, OR: [{ organizationId }, { organizationId: null }] },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy API Key');
    await this.prisma.apiKeyPool.delete({ where: { id } });
    return { success: true };
  }

  async testKey(organizationId: string, id: string) {
    const existing = await this.prisma.apiKeyPool.findFirst({
      where: { id, OR: [{ organizationId }, { organizationId: null }] },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy API Key');

    const apiKey = decryptSecret(existing.keyValue);
    const provider = createAiProvider({
      provider: existing.provider,
      apiKey,
      model: existing.model ?? undefined,
      baseUrl: existing.baseUrl ?? undefined,
    });
    const res = await provider.testConnection();
    await this.prisma.apiKeyPool.update({
      where: { id },
      data: {
        lastError: res.ok ? null : res.message,
        errorCount: res.ok ? existing.errorCount : { increment: 1 },
      },
    });
    return res;
  }

  /** Pick highest-priority, least-used ACTIVE key (decrypting server-side only). */
  async pick(
    provider?: string,
    organizationId?: string,
  ): Promise<{
    id: string;
    provider: string;
    keyValue: string;
    model?: string | null;
    baseUrl?: string | null;
  } | null> {
    const now = new Date();
    const where: Record<string, unknown> = {
      status: 'ACTIVE',
      OR: [{ cooldownUntil: null }, { cooldownUntil: { lt: now } }],
    };
    if (provider) where['provider'] = provider.toLowerCase();
    if (organizationId) {
      where['AND'] = [
        { OR: [{ organizationId }, { organizationId: null }] },
      ];
    }

    const keys = await this.prisma.apiKeyPool.findMany({
      where,
      orderBy: [{ priority: 'desc' }, { usageCount: 'asc' }, { lastUsedAt: 'asc' }],
      take: 1,
    });
    if (keys.length === 0) return null;
    const key = keys[0];
    await this.prisma.apiKeyPool.update({
      where: { id: key.id },
      data: { usageCount: { increment: 1 }, lastUsedAt: new Date() },
    });
    return {
      id: key.id,
      provider: key.provider,
      keyValue: decryptSecret(key.keyValue),
      model: key.model,
      baseUrl: key.baseUrl,
    };
  }

  async markRateLimited(keyId: string, cooldownMs = 60_000, errorMsg?: string) {
    await this.prisma.apiKeyPool.update({
      where: { id: keyId },
      data: {
        status: 'COOLDOWN',
        cooldownUntil: new Date(Date.now() + cooldownMs),
        errorCount: { increment: 1 },
        lastError: errorMsg ?? 'Rate limited',
      },
    });
    this.logger.warn(
      `⛔ ApiKeyPool key ${keyId.slice(0, 8)} cooldown ${cooldownMs / 1000}s`,
    );
  }

  async markError(keyId: string, errorMsg: string) {
    await this.prisma.apiKeyPool.update({
      where: { id: keyId },
      data: {
        errorCount: { increment: 1 },
        lastError: errorMsg.slice(0, 500),
      },
    });
  }

  async reviveExpired() {
    await this.prisma.apiKeyPool.updateMany({
      where: { status: 'COOLDOWN', cooldownUntil: { lt: new Date() } },
      data: { status: 'ACTIVE', cooldownUntil: null },
    });
  }
}
