import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { ContentService } from '../content/content.service';
import { ImageService } from '../image/image.service';
import { QualityService } from '../quality/quality.service';
import { NotificationService } from '../notification/notification.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AutomationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contentService: ContentService,
    private readonly imageService: ImageService,
    private readonly qualityService: QualityService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  async listRules(organizationId: string) {
    return this.prisma.automationRule.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { executions: true } } },
    });
  }

  async createRule(
    organizationId: string,
    userId: string,
    dto: {
      name: string;
      description?: string;
      triggerType: string;
      triggerConfig?: Record<string, unknown>;
      conditions?: Record<string, unknown>;
      actions: { type: string; config?: Record<string, unknown> }[];
    },
  ) {
    if (!dto.name?.trim() || !dto.triggerType?.trim()) {
      throw new BadRequestException('Tên workflow và Trigger không được để trống');
    }
    if (!Array.isArray(dto.actions) || dto.actions.length === 0) {
      throw new BadRequestException('Workflow cần ít nhất 1 Action');
    }
    const rule = await this.prisma.automationRule.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        triggerType: dto.triggerType.trim(),
        triggerConfig: (dto.triggerConfig ?? {}) as object,
        conditions: (dto.conditions ?? {}) as object,
        actions: dto.actions as object,
      },
    });
    await this.audit.log({
      organizationId,
      userId,
      action: 'AUTOMATION_CREATED',
      target: `automation:${rule.id}`,
      metadata: { name: rule.name },
    });
    return rule;
  }

  async toggleRule(organizationId: string, id: string, enabled: boolean) {
    const rule = await this.prisma.automationRule.findFirst({
      where: { id, organizationId },
    });
    if (!rule) throw new NotFoundException('Không tìm thấy workflow');
    return this.prisma.automationRule.update({
      where: { id },
      data: { enabled },
    });
  }

  async deleteRule(organizationId: string, id: string) {
    const rule = await this.prisma.automationRule.findFirst({
      where: { id, organizationId },
    });
    if (!rule) throw new NotFoundException('Không tìm thấy workflow');
    await this.prisma.automationRule.delete({ where: { id } });
    return { success: true };
  }

  /** Thực thi workflow thật: chạy tuần tự các Action Nodes và ghi log Execution */
  async runRule(
    organizationId: string,
    userId: string,
    id: string,
    payload?: Record<string, unknown>,
  ) {
    const rule = await this.prisma.automationRule.findFirst({
      where: { id, organizationId },
    });
    if (!rule) throw new NotFoundException('Không tìm thấy workflow');

    const execution = await this.prisma.automationExecution.create({
      data: {
        ruleId: rule.id,
        organizationId,
        status: 'RUNNING',
        triggerPayload: (payload ?? {}) as object,
      },
    });

    const stepResults: { action: string; status: string; detail?: unknown }[] = [];
    let lastContentId: string | undefined = payload?.['contentId'] as string | undefined;

    try {
      const actions = (Array.isArray(rule.actions) ? rule.actions : []) as {
        type: string;
        config?: Record<string, unknown>;
      }[];

      for (const action of actions) {
        const cfg = action.config ?? {};
        if (action.type === 'CREATE_CONTENT') {
          const topic =
            String(payload?.['topic'] ?? cfg['topic'] ?? rule.name);
          const created = await this.contentService.create(
            {
              title: topic,
              prompt: String(cfg['prompt'] ?? `Viết bài marketing về: ${topic}`),
              brandId: (cfg['brandId'] as string) || undefined,
              campaignId: (cfg['campaignId'] as string) || undefined,
            },
            organizationId,
            userId,
          );
          lastContentId = created.id;
          await this.contentService.generate(organizationId, created.id, {
            variantsCount: Number(cfg['variantsCount'] ?? 2),
          });
          stepResults.push({
            action: action.type,
            status: 'QUEUED',
            detail: { contentId: created.id },
          });
        } else if (action.type === 'GENERATE_IMAGE') {
          const prompt = String(
            payload?.['imagePrompt'] ?? cfg['prompt'] ?? rule.name,
          );
          const res = await this.imageService.generate(organizationId, {
            prompt,
            variantsCount: Number(cfg['variantsCount'] ?? 1),
            aspectRatio: (cfg['aspectRatio'] as string) ?? '1:1',
          });
          stepResults.push({
            action: action.type,
            status: 'QUEUED',
            detail: { mediaAssetId: res.asset.id },
          });
        } else if (action.type === 'QUALITY_CHECK' && lastContentId) {
          const res = await this.qualityService.create(organizationId, {
            contentId: lastContentId,
          });
          stepResults.push({
            action: action.type,
            status: 'QUEUED',
            detail: { checkId: res.check.id },
          });
        } else if (action.type === 'SUBMIT_APPROVAL' && lastContentId) {
          await this.contentService.submitApproval(
            organizationId,
            lastContentId,
            userId,
          );
          stepResults.push({
            action: action.type,
            status: 'COMPLETED',
            detail: { contentId: lastContentId },
          });
        } else if (action.type === 'NOTIFY') {
          await this.notifications.createInApp({
            organizationId,
            type: 'AUTOMATION',
            title: `Workflow: ${rule.name}`,
            message: String(cfg['message'] ?? `Workflow "${rule.name}" đã chạy thành công.`),
            resourceType: 'automation',
            resourceId: rule.id,
          });
          stepResults.push({ action: action.type, status: 'COMPLETED' });
        } else {
          stepResults.push({
            action: action.type,
            status: 'SKIPPED',
            detail: 'Missing prerequisite or unsupported node',
          });
        }
      }

      await this.prisma.automationRule.update({
        where: { id: rule.id },
        data: { lastRunAt: new Date(), runCount: { increment: 1 } },
      });

      return await this.prisma.automationExecution.update({
        where: { id: execution.id },
        data: {
          status: 'COMPLETED',
          result: { steps: stepResults } as object,
          completedAt: new Date(),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return await this.prisma.automationExecution.update({
        where: { id: execution.id },
        data: {
          status: 'FAILED',
          error: msg,
          result: { steps: stepResults } as object,
          completedAt: new Date(),
        },
      });
    }
  }

  async listExecutions(organizationId: string, limit = 30) {
    return this.prisma.automationExecution.findMany({
      where: { organizationId },
      orderBy: { startedAt: 'desc' },
      take: Math.min(limit, 100),
      include: { rule: { select: { id: true, name: true, triggerType: true } } },
    });
  }
}
