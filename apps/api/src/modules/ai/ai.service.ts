import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { ApiKeyPoolService } from '../api-key-pool/api-key-pool.service';
import {
  createAiProvider,
  resolveAiConfigFromEnv,
  AiNotConfiguredError,
  AiProviderRequestError,
  type AiGenerateResult,
} from '@ama/ai-engine';

@Injectable()
export class AiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly keyPool: ApiKeyPoolService,
  ) {}

  async getStatus(organizationId: string) {
    await this.keyPool.reviveExpired();
    const activePoolKeys = await this.prisma.apiKeyPool.findMany({
      where: {
        status: 'ACTIVE',
        OR: [{ organizationId }, { organizationId: null }],
      },
      orderBy: [{ priority: 'desc' }],
      select: { id: true, provider: true, model: true, label: true },
    });
    const envCfg = resolveAiConfigFromEnv();

    if (activePoolKeys.length > 0) {
      const top = activePoolKeys[0];
      return {
        mode: 'live' as const,
        source: 'api_key_pool',
        provider: top.provider,
        model: top.model || envCfg.model,
        activePoolCount: activePoolKeys.length,
        hasApiKey: true,
      };
    }

    if (envCfg.provider === 'mock') {
      return {
        mode: 'mock' as const,
        source: 'env',
        provider: 'mock',
        model: envCfg.model,
        activePoolCount: 0,
        hasApiKey: Boolean(envCfg.apiKey),
      };
    }

    return {
      mode: envCfg.apiKey ? ('live' as const) : ('not_configured' as const),
      source: 'env',
      provider: envCfg.provider,
      model: envCfg.model,
      activePoolCount: 0,
      hasApiKey: Boolean(envCfg.apiKey),
    };
  }

  async buildBrandSystemPrompt(organizationId: string, brandId?: string) {
    if (!brandId) return undefined;
    const brand = await this.prisma.brand.findFirst({
      where: { id: brandId, organizationId },
    });
    if (!brand) return undefined;
    const voice = (brand.voiceConfig ?? {}) as Record<string, unknown>;
    const lines = [
      `Bạn là chuyên gia sáng tạo nội dung marketing cho thương hiệu "${brand.name}".`,
      brand.description ? `Mô tả thương hiệu: ${brand.description}` : '',
      brand.industry ? `Ngành hàng: ${brand.industry}` : '',
      brand.targetAudience
        ? `Khách hàng mục tiêu: ${brand.targetAudience}`
        : '',
      voice['tone'] ? `Giọng văn: ${voice['tone']}` : '',
      voice['language'] ? `Ngôn ngữ: ${voice['language']}` : '',
      brand.hashtagRules ? `Quy tắc hashtag: ${brand.hashtagRules}` : '',
      brand.ctaRules ? `Quy tắc CTA: ${brand.ctaRules}` : '',
      brand.guidelines ? `Hướng dẫn/cấm kỵ nội dung: ${brand.guidelines}` : '',
    ].filter(Boolean);
    return lines.join('\n');
  }

  async generateText(params: {
    organizationId: string;
    prompt: string;
    systemPrompt?: string;
    provider?: string;
    model?: string;
    temperature?: number;
    maxTokens?: number;
    operation?: string;
    brandId?: string;
  }): Promise<AiGenerateResult> {
    await this.keyPool.reviveExpired();

    const poolKey = await this.keyPool.pick(
      params.provider,
      params.organizationId,
    );
    const envCfg = resolveAiConfigFromEnv();
    const providerName = poolKey?.provider ?? params.provider ?? envCfg.provider;
    const apiKey = poolKey?.keyValue ?? (providerName === envCfg.provider ? envCfg.apiKey : undefined);
    const model = params.model ?? poolKey?.model ?? envCfg.model;
    const baseUrl = poolKey?.baseUrl ?? envCfg.baseUrl;

    const brandPrompt = await this.buildBrandSystemPrompt(
      params.organizationId,
      params.brandId,
    );
    const systemPrompt = [brandPrompt, params.systemPrompt]
      .filter(Boolean)
      .join('\n\n') || undefined;

    const ai = createAiProvider({
      provider: providerName,
      apiKey,
      model,
      baseUrl,
    });

    try {
      const result = await ai.generateText({
        prompt: params.prompt,
        systemPrompt,
        temperature: params.temperature,
        model,
        maxTokens: params.maxTokens,
      });

      await this.prisma.aiUsageLog.create({
        data: {
          organizationId: params.organizationId,
          provider: result.provider,
          model: result.model,
          operation: params.operation ?? 'generate_text',
          tokensUsed: Math.round(result.tokensUsed),
          latencyMs: result.latencyMs ?? null,
          status: 'SUCCESS',
        },
      });
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (poolKey && err instanceof AiProviderRequestError && err.status === 429) {
        await this.keyPool.markRateLimited(poolKey.id, 60_000, msg);
      } else if (poolKey) {
        await this.keyPool.markError(poolKey.id, msg);
      }
      await this.prisma.aiUsageLog.create({
        data: {
          organizationId: params.organizationId,
          provider: providerName,
          model: model ?? 'unknown',
          operation: params.operation ?? 'generate_text',
          tokensUsed: 0,
          status: 'FAILED',
          error: msg.slice(0, 500),
        },
      });
      if (err instanceof AiNotConfiguredError) {
        throw new BadRequestException(err.message);
      }
      throw new BadRequestException(`AI lỗi (${providerName}): ${msg}`);
    }
  }

  async testConnection(organizationId: string, providerOverride?: string) {
    const poolKey = await this.keyPool.pick(providerOverride, organizationId);
    const envCfg = resolveAiConfigFromEnv();
    const providerName = poolKey?.provider ?? providerOverride ?? envCfg.provider;
    const apiKey = poolKey?.keyValue ?? (providerName === envCfg.provider ? envCfg.apiKey : undefined);
    const ai = createAiProvider({
      provider: providerName,
      apiKey,
      model: poolKey?.model ?? envCfg.model,
      baseUrl: poolKey?.baseUrl ?? envCfg.baseUrl,
    });
    return ai.testConnection();
  }

  async getUsageLogs(organizationId: string, limit = 50) {
    const [logs, summary] = await Promise.all([
      this.prisma.aiUsageLog.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: Math.min(limit, 100),
      }),
      this.prisma.aiUsageLog.aggregate({
        where: { organizationId },
        _sum: { tokensUsed: true },
        _count: { _all: true },
      }),
    ]);
    return {
      totalCalls: summary._count._all,
      totalTokens: summary._sum.tokensUsed ?? 0,
      logs,
    };
  }
}
