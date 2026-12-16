import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { CreativePipelineService } from './creative-pipeline.service';
import { AiService } from '../ai/ai.service';

/**
 * AI Orchestrator/Controller điều khiển toàn hệ thống.
 *
 * Vòng lặp: lập kế hoạch theo brand/mục tiêu -> chọn chủ đề/nguồn ->
 * ra lệnh Creative Pipeline (Content/Image/Video/Thumbnail/Media Library)
 * -> chấm chất lượng -> quyết định đích đăng + thời điểm -> job chờ duyệt
 * -> theo dõi analytics/kết quả để điều chỉnh vòng sau.
 *
 * Khi chưa có API key AI thật, planner chạy rule-based và ghi rõ
 * planner='mock-rule-based'. Khi có provider thật qua AiService
 * (provider abstraction sẵn có), planner dùng LLM để đề xuất kế hoạch
 * nhưng mọi hành động vẫn qua guardrail bên dưới.
 *
 * Guardrail bắt buộc:
 * - kill switch (enabled=false) dừng ngay;
 * - ngân sách chi phí AI tối đa/ngày (ước tính từ AiUsageLog);
 * - giới hạn số bài/ngày và tần suất từng đích;
 * - ngưỡng duyệt: luôn chờ người duyệt trước khi đăng thật,
 *   điểm chất lượng thấp càng không được tự đăng;
 * - audit log mọi quyết định;
 * - chỉ dùng kênh/đích đã cấu hình trong tổ chức, không tự ý dùng
 *   token/tài khoản ngoài phạm vi; không spam/nè điều khoản nền tảng.
 */

export interface OrchestratorConfig {
  brandId?: string;
  goal?: string;
  topicPool?: string[];
  websiteUrls?: string[];
  channelId?: string;
  destinationKind?: 'facebook_page' | 'facebook_group' | 'classified_mock' | 'mock';
  maxPostsPerDay: number;
  maxCostUsdPerDay: number;
  qualityThreshold: number;
  requireApproval: boolean;
  aspectRatio?: string;
}

const DEFAULT_CONFIG: OrchestratorConfig = {
  maxPostsPerDay: 3,
  maxCostUsdPerDay: 1,
  qualityThreshold: 70,
  requireApproval: true,
  aspectRatio: '9:16',
};

// Ước tính chi phí bảo thủ khi chưa có bảng giá provider thật.
const USD_PER_1K_TOKENS = 0.002;

@Injectable()
export class AiOrchestratorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pipeline: CreativePipelineService,
    private readonly ai: AiService,
  ) {}

  private async audit(
    organizationId: string,
    userId: string | undefined,
    action: string,
    metadata: Record<string, unknown>,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: {
          organizationId,
          userId: userId ?? null,
          action,
          target: 'ai-orchestrator',
          metadata: metadata as object,
        },
      });
    } catch {
      // audit không được làm sập luồng chính
    }
  }

  private async getRule(organizationId: string) {
    return this.prisma.automationRule.findFirst({
      where: { organizationId, triggerType: 'AI_ORCHESTRATOR' },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getConfig(organizationId: string) {
    const rule = await this.getRule(organizationId);
    if (!rule) {
      return { enabled: false, config: DEFAULT_CONFIG, configured: false };
    }
    const actions = (Array.isArray(rule.actions) ? rule.actions : []) as {
      config?: OrchestratorConfig;
    }[];
    return {
      enabled: rule.enabled,
      configured: true,
      ruleId: rule.id,
      config: { ...DEFAULT_CONFIG, ...(actions[0]?.config ?? {}) },
      lastRunAt: rule.lastRunAt,
      runCount: rule.runCount,
    };
  }

  async setConfig(
    organizationId: string,
    userId: string,
    dto: Partial<OrchestratorConfig> & { enabled?: boolean },
  ) {
    const current = await this.getConfig(organizationId);
    const config: OrchestratorConfig = {
      ...current.config,
      ...dto,
      maxPostsPerDay: Math.min(Math.max(dto.maxPostsPerDay ?? current.config.maxPostsPerDay, 1), 20),
      maxCostUsdPerDay: Math.min(Math.max(dto.maxCostUsdPerDay ?? current.config.maxCostUsdPerDay, 0), 100),
      qualityThreshold: Math.min(Math.max(dto.qualityThreshold ?? current.config.qualityThreshold, 0), 100),
      // Guardrail cứng: không cho tắt duyệt người dùng ở lớp orchestrator.
      requireApproval: true,
    };
    const enabled = dto.enabled ?? current.enabled;
    const rule = current.ruleId
      ? await this.prisma.automationRule.update({
          where: { id: current.ruleId },
          data: {
            enabled,
            actions: [{ type: 'AI_ORCHESTRATOR', config }] as object,
          },
        })
      : await this.prisma.automationRule.create({
          data: {
            organizationId,
            name: 'AI Orchestrator',
            description: 'AI điều khiển pipeline nội dung với guardrail',
            triggerType: 'AI_ORCHESTRATOR',
            triggerConfig: {} as object,
            conditions: {} as object,
            actions: [{ type: 'AI_ORCHESTRATOR', config }] as object,
            enabled,
          },
        });
    await this.audit(organizationId, userId, 'AI_ORCHESTRATOR_CONFIG', {
      enabled,
      config,
    });
    return { enabled: rule.enabled, ruleId: rule.id, config };
  }

  /** Kill switch: tắt tự động ngay lập tức. */
  async killSwitch(organizationId: string, userId: string) {
    return this.setConfig(organizationId, userId, { enabled: false });
  }

  private async todayStats(organizationId: string) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const [postsToday, usage] = await Promise.all([
      this.prisma.content.count({
        where: { organizationId, createdAt: { gte: start } },
      }),
      this.prisma.aiUsageLog.aggregate({
        where: { organizationId, createdAt: { gte: start } },
        _sum: { tokensUsed: true },
      }),
    ]);
    const tokens = usage._sum.tokensUsed ?? 0;
    return {
      postsToday,
      tokensToday: tokens,
      estimatedCostUsd: Number(((tokens / 1000) * USD_PER_1K_TOKENS).toFixed(4)),
    };
  }

  private async recentPerformance(organizationId: string) {
    const snapshots = await this.prisma.analyticsSnapshot.findMany({
      where: { organizationId },
      orderBy: { syncedAt: 'desc' },
      take: 20,
    });
    const totalEngagement = snapshots.reduce((a, s) => a + s.engagement, 0);
    return {
      snapshots: snapshots.length,
      totalEngagement,
      note:
        snapshots.length === 0
          ? 'Chưa có analytics thật, vòng này dùng kế hoạch mặc định'
          : 'Đã đọc analytics gần nhất để điều chỉnh chủ đề/đích',
    };
  }

  /**
   * Chạy một vòng AI điều khiển.
   * dryRun=true chỉ lập kế hoạch + kiểm tra guardrail, không tạo bài.
   */
  async runCycle(
    organizationId: string,
    userId: string,
    dto: { dryRun?: boolean; goal?: string } = {},
  ) {
    const { enabled, config, ruleId } = await this.getConfig(organizationId);
    const stats = await this.todayStats(organizationId);
    const performance = await this.recentPerformance(organizationId);

    const decisions: { step: string; decision: string; reason: string }[] = [];
    const stop = async (reason: string) => {
      decisions.push({ step: 'guardrail', decision: 'STOP', reason });
      await this.audit(organizationId, userId, 'AI_ORCHESTRATOR_STOP', {
        reason,
        stats,
        config,
      });
      return {
        status: 'STOPPED',
        reason,
        planner: 'mock-rule-based',
        decisions,
        stats,
        performance,
        config,
      };
    };

    if (!enabled) return stop('Kill switch đang tắt (orchestrator chưa bật)');
    if (stats.postsToday >= config.maxPostsPerDay) {
      return stop(
        `Đã đạt giới hạn ${config.maxPostsPerDay} bài/ngày (hôm nay ${stats.postsToday})`,
      );
    }
    if (stats.estimatedCostUsd >= config.maxCostUsdPerDay) {
      return stop(
        `Đã đạt ngân sách AI ${config.maxCostUsdPerDay} USD/ngày (ước tính ${stats.estimatedCostUsd} USD)`,
      );
    }
    decisions.push({
      step: 'guardrail',
      decision: 'ALLOW',
      reason: `Bài hôm nay ${stats.postsToday}/${config.maxPostsPerDay}, chi phí ước tính ${stats.estimatedCostUsd}/${config.maxCostUsdPerDay} USD`,
    });

    // Lập kế hoạch: LLM thật nếu provider không phải mock, ngược lại rule-based.
    let planner = 'mock-rule-based';
    let planNote = 'Rule-based planner (chưa có API key AI thật), ghi rõ là mock';
    const aiStatus = await this.ai
      .getStatus(organizationId)
      .catch(() => null) as { mode?: string; provider?: string } | null;
    if (aiStatus && aiStatus.mode && aiStatus.mode !== 'mock') {
      try {
        const plan = await this.ai.generateText({
          organizationId,
          brandId: config.brandId,
          operation: 'ai_orchestrator_plan',
          prompt: [
            `Mục tiêu: ${dto.goal ?? config.goal ?? 'tăng tương tác Fanpage'}.`,
            `Hiệu quả gần nhất: ${JSON.stringify(performance)}.`,
            'Đề xuất ngắn gọn: 1 chủ đề bài hôm nay, góc tiếp cận, đích đăng phù hợp (Facebook Page/Group/rao vặt) và lý do. Không đề xuất spam hay vi phạm điều khoản nền tảng.',
          ].join('\n'),
        });
        planner = `llm:${plan.provider}/${plan.model}`;
        planNote = plan.text.slice(0, 1000);
      } catch (err) {
        planNote = `LLM planner lỗi (${err instanceof Error ? err.message : String(err)}), fallback rule-based mock`;
      }
    }
    decisions.push({ step: 'plan', decision: planner, reason: planNote });

    const destinationKind = config.destinationKind ?? 'mock';
    decisions.push({
      step: 'destination',
      decision: destinationKind,
      reason: config.channelId
        ? 'Dùng kênh đã cấu hình trong tổ chức'
        : 'Chưa cấu hình kênh đích, pipeline tạo job chờ duyệt với kênh mock nếu có',
    });
    decisions.push({
      step: 'approval',
      decision: 'REQUIRE_HUMAN_APPROVAL',
      reason: `Ngưỡng chất lượng ${config.qualityThreshold}; mọi bài/tin đều chờ người duyệt trước khi đăng thật`,
    });

    if (dto.dryRun) {
      await this.audit(organizationId, userId, 'AI_ORCHESTRATOR_DRY_RUN', {
        decisions,
        stats,
      });
      return {
        status: 'DRY_RUN',
        planner,
        decisions,
        stats,
        performance,
        config,
      };
    }

    const run = await this.pipeline.run(organizationId, userId, {
      brandId: config.brandId,
      topicPool: config.topicPool,
      channelId: config.channelId,
      aspectRatio: config.aspectRatio,
      withImage: true,
      withVideo: true,
      withThumbnail: true,
      createPublishingJob: true,
    });
    decisions.push({
      step: 'execute',
      decision: 'PIPELINE_QUEUED',
      reason: `Content ${run.contentId}, chủ đề "${run.topic}" (${run.topicSource})`,
    });

    if (ruleId) {
      const execution = await this.prisma.automationExecution.create({
        data: {
          ruleId,
          organizationId,
          status: 'COMPLETED',
          triggerPayload: { goal: dto.goal ?? config.goal ?? null } as object,
          result: { decisions, run, stats, performance } as object,
          completedAt: new Date(),
        },
      });
      await this.prisma.automationRule.update({
        where: { id: ruleId },
        data: { lastRunAt: new Date(), runCount: { increment: 1 } },
      });
      await this.audit(organizationId, userId, 'AI_ORCHESTRATOR_RUN', {
        executionId: execution.id,
        contentId: run.contentId,
        decisions,
      });
      return {
        status: 'QUEUED',
        planner,
        executionId: execution.id,
        run,
        decisions,
        stats,
        performance,
        config,
      };
    }

    await this.audit(organizationId, userId, 'AI_ORCHESTRATOR_RUN', {
      contentId: run.contentId,
      decisions,
    });
    return {
      status: 'QUEUED',
      planner,
      run,
      decisions,
      stats,
      performance,
      config,
    };
  }

  async history(organizationId: string, limit = 20) {
    const rule = await this.getRule(organizationId);
    if (!rule) return { executions: [], audit: [] };
    const [executions, audit] = await Promise.all([
      this.prisma.automationExecution.findMany({
        where: { organizationId, ruleId: rule.id },
        orderBy: { startedAt: 'desc' },
        take: Math.min(limit, 100),
      }),
      this.prisma.auditLog.findMany({
        where: {
          organizationId,
          action: { startsWith: 'AI_ORCHESTRATOR' },
        },
        orderBy: { createdAt: 'desc' },
        take: Math.min(limit, 100),
      }),
    ]);
    return { executions, audit };
  }
}
