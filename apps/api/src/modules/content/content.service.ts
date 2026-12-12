import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { Queue } from 'bull';
import { InjectQueue } from '@nestjs/bull';
import { AiService } from '../ai/ai.service';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notification/notification.service';
import {
  CreateContentDto,
  UpdateContentDto,
  ListContentDto,
  GenerateContentDto,
} from './content.dto';

const REWRITE_INSTRUCTIONS: Record<string, string> = {
  rewrite: 'Viết lại bài viết này mượt mà, tự nhiên và thu hút hơn, giữ nguyên thông điệp chính.',
  shorten: 'Rút gọn bài viết này thành phiên bản súc tích (dưới 120 từ), giữ lại điểm nhấn quan trọng và CTA.',
  expand: 'Mở rộng bài viết này với ví dụ thực tế, lợi ích chi tiết và lời kêu gọi hành động rõ ràng.',
  sales: 'Chuyển giọng văn sang bán hàng tự nhiên, nhấn mạnh giá trị cho khách hàng và CTA khéo léo.',
  professional: 'Chuyển giọng văn sang chuyên gia, đáng tin cậy, chuẩn mực doanh nghiệp.',
  storytelling: 'Chuyển bài viết sang phong cách kể chuyện (storytelling) gần gũi, giàu cảm xúc.',
  humorous: 'Chuyển bài viết sang giọng văn dí dỏm, thân thiện và dễ chia sẻ.',
  ads: 'Viết lại thành bài quảng cáo Facebook có hook mạnh ở 2 dòng đầu, bullet lợi ích và CTA rõ.',
  hashtags: 'Chỉ tạo 8-12 hashtag tiếng Việt và tiếng Anh phù hợp nhất cho bài viết này, cách nhau bằng dấu cách.',
  cta: 'Đề xuất 3 câu Call-to-Action (CTA) tự nhiên, lịch sự và hiệu quả nhất cho bài viết này.',
};

const BULK_ANGLES = [
  'Góc tiếp cận lợi ích thực tế cho khách hàng',
  'Góc tiếp cận câu chuyện / trải nghiệm thực tế',
  'Góc tiếp cận giải đáp thắc mắc thường gặp (FAQ)',
  'Góc tiếp cận chia sẻ kiến thức / mẹo hữu ích',
  'Góc tiếp cận đánh giá chi tiết & bằng chứng tin cậy',
  'Góc tiếp cận ưu đãi & lời mời trải nghiệm nhẹ nhàng',
];

@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('content.generate') private readonly generateQueue: Queue,
    private readonly aiService: AiService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  private async ensureOwned(organizationId: string, id: string) {
    const content = await this.prisma.content.findFirst({
      where: { id, organizationId },
    });
    if (!content) throw new NotFoundException('Không tìm thấy content');
    return content;
  }

  private async ensureBrandOwned(organizationId: string, brandId: string) {
    const brand = await this.prisma.brand.findFirst({
      where: { id: brandId, organizationId },
    });
    if (!brand) throw new NotFoundException('Không tìm thấy brand');
    return brand;
  }

  private async ensureCampaignOwned(organizationId: string, campaignId: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, organizationId },
    });
    if (!campaign) throw new NotFoundException('Không tìm thấy chiến dịch');
    return campaign;
  }

  async findAll(organizationId: string, params: ListContentDto) {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 20, 100);
    const where: Record<string, unknown> = { organizationId };
    if (params.status) where['status'] = params.status;
    if (params.brandId) where['brandId'] = params.brandId;
    if (params.campaignId) where['campaignId'] = params.campaignId;
    if (params.search) {
      where['title'] = { contains: params.search, mode: 'insensitive' };
    }

    const [items, total] = await Promise.all([
      this.prisma.content.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          brand: { select: { id: true, name: true } },
          campaign: { select: { id: true, name: true } },
          _count: {
            select: { versions: true, variants: true, mediaUsages: true },
          },
        },
      }),
      this.prisma.content.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async findOne(organizationId: string, id: string) {
    const content = await this.prisma.content.findFirst({
      where: { id, organizationId },
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
        variants: { orderBy: { variantNumber: 'asc' } },
        mediaUsages: {
          include: { mediaAsset: { include: { variants: true } } },
        },
        qualityChecks: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          include: { issues: true },
        },
        brand: true,
        campaign: true,
      },
    });
    if (!content) throw new NotFoundException('Không tìm thấy content');
    return content;
  }

  async create(dto: CreateContentDto, organizationId: string, userId?: string) {
    if (dto.brandId) {
      await this.ensureBrandOwned(organizationId, dto.brandId);
    }
    if (dto.campaignId) {
      await this.ensureCampaignOwned(organizationId, dto.campaignId);
    }
    const created = await this.prisma.content.create({
      data: {
        title: dto.title,
        prompt: dto.prompt,
        organizationId,
        userId,
        brandId: dto.brandId || undefined,
        campaignId: dto.campaignId || undefined,
        contentType: dto.contentType ?? 'post',
        hashtags: dto.hashtags,
        cta: dto.cta,
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : undefined,
      },
    });
    await this.audit.log({
      organizationId,
      userId,
      action: 'CONTENT_CREATED',
      target: `content:${created.id}`,
      metadata: { title: created.title },
    });
    return created;
  }

  async update(
    organizationId: string,
    id: string,
    dto: UpdateContentDto,
    userId?: string,
  ) {
    await this.ensureOwned(organizationId, id);

    const data: Record<string, unknown> = {};
    if (dto.title !== undefined) data['title'] = dto.title;
    if (dto.status !== undefined) data['status'] = dto.status;
    if (dto.brandId !== undefined) {
      await this.ensureBrandOwned(organizationId, dto.brandId);
      data['brandId'] = dto.brandId || null;
    }
    if (dto.campaignId !== undefined) {
      await this.ensureCampaignOwned(organizationId, dto.campaignId);
      data['campaignId'] = dto.campaignId || null;
    }
    if (dto.contentType !== undefined) data['contentType'] = dto.contentType;
    if (dto.hashtags !== undefined) data['hashtags'] = dto.hashtags;
    if (dto.cta !== undefined) data['cta'] = dto.cta;
    if (dto.scheduledAt !== undefined) {
      data['scheduledAt'] = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    }

    if (dto.body !== undefined) {
      const last = await this.prisma.contentVersion.findFirst({
        where: { contentId: id },
        orderBy: { versionNumber: 'desc' },
        select: { versionNumber: true },
      });
      const version = await this.prisma.contentVersion.create({
        data: {
          contentId: id,
          versionNumber: (last?.versionNumber ?? 0) + 1,
          body: dto.body,
          aiProvider: 'manual',
          aiModel: 'manual-edit',
        },
      });
      data['currentVersionId'] = version.id;
    }

    const updated = await this.prisma.content.update({
      where: { id },
      data,
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
        variants: true,
        brand: true,
        campaign: true,
      },
    });
    await this.audit.log({
      organizationId,
      userId,
      action: 'CONTENT_UPDATED',
      target: `content:${id}`,
      metadata: { status: dto.status, hasNewBody: dto.body !== undefined },
    });
    return updated;
  }

  async remove(organizationId: string, id: string, userId?: string) {
    await this.ensureOwned(organizationId, id);
    await this.prisma.content.delete({ where: { id } });
    await this.audit.log({
      organizationId,
      userId,
      action: 'CONTENT_DELETED',
      target: `content:${id}`,
    });
    return { success: true };
  }

  async duplicate(organizationId: string, id: string, userId?: string) {
    const src = await this.findOne(organizationId, id);
    const created = await this.prisma.content.create({
      data: {
        organizationId,
        userId: userId ?? src.userId,
        brandId: src.brandId,
        campaignId: src.campaignId,
        contentType: src.contentType,
        hashtags: src.hashtags,
        cta: src.cta,
        title: `${src.title} (Bản sao)`,
        prompt: src.prompt,
        status: 'DRAFT',
      },
    });
    const currentVer =
      src.versions.find((v) => v.id === src.currentVersionId) ?? src.versions[0];
    if (currentVer) {
      const ver = await this.prisma.contentVersion.create({
        data: {
          contentId: created.id,
          versionNumber: 1,
          body: currentVer.body,
          aiProvider: 'duplicate',
          aiModel: 'duplicate',
        },
      });
      await this.prisma.content.update({
        where: { id: created.id },
        data: { currentVersionId: ver.id },
      });
    }
    return this.findOne(organizationId, created.id);
  }

  async attachMedia(
    organizationId: string,
    contentId: string,
    mediaAssetId: string,
    role = 'gallery',
  ) {
    await this.ensureOwned(organizationId, contentId);
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: mediaAssetId, organizationId },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy media asset');
    if (asset.status === 'FAILED') {
      throw new BadRequestException('Không thể đính kèm media bị lỗi');
    }
    return this.prisma.mediaUsage.upsert({
      where: {
        mediaAssetId_contentId_role: { mediaAssetId, contentId, role },
      },
      create: { mediaAssetId, contentId, role },
      update: {},
      include: { mediaAsset: { include: { variants: true } } },
    });
  }

  async detachMedia(
    organizationId: string,
    contentId: string,
    mediaAssetId: string,
  ) {
    await this.ensureOwned(organizationId, contentId);
    await this.prisma.mediaUsage.deleteMany({
      where: { contentId, mediaAssetId },
    });
    return { success: true };
  }

  async generate(organizationId: string, id: string, dto: GenerateContentDto) {
    const content = await this.ensureOwned(organizationId, id);
    const promptWithStyle = dto.style
      ? `${dto.prompt ?? content.prompt}\nPhong cách viết: ${dto.style}.`
      : dto.prompt ?? content.prompt;

    const job = await this.generateQueue.add(
      'generate',
      {
        contentId: id,
        organizationId,
        brandId: content.brandId ?? undefined,
        prompt: promptWithStyle,
        variantsCount: dto.variantsCount ?? 3,
        temperature: dto.temperature ?? 0.7,
        provider: dto.provider,
        model: dto.model,
      },
      { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
    );
    await this.prisma.content.update({
      where: { id },
      data: { status: 'GENERATING' },
    });
    return { jobId: String(job.id) };
  }

  /** AI inline transform (rewrite / shorten / expand / hashtags / cta / tone) */
  async aiTransform(
    organizationId: string,
    id: string,
    dto: { mode: string; text?: string; customInstruction?: string },
  ) {
    const content = await this.findOne(organizationId, id);
    const currentBody =
      dto.text ??
      content.versions.find((v) => v.id === content.currentVersionId)?.body ??
      content.versions[0]?.body ??
      content.prompt;

    const instruction =
      dto.customInstruction?.trim() ||
      REWRITE_INSTRUCTIONS[dto.mode] ||
      REWRITE_INSTRUCTIONS['rewrite'];

    const res = await this.aiService.generateText({
      organizationId,
      brandId: content.brandId ?? undefined,
      operation: `content_${dto.mode}`,
      prompt: `${instruction}\n\nTiêu đề: ${content.title}\nNội dung:\n${currentBody}`,
    });

    if (dto.mode === 'hashtags') {
      await this.prisma.content.update({
        where: { id },
        data: { hashtags: res.text },
      });
      return { mode: dto.mode, output: res.text, ai: res };
    }
    if (dto.mode === 'cta') {
      await this.prisma.content.update({
        where: { id },
        data: { cta: res.text },
      });
      return { mode: dto.mode, output: res.text, ai: res };
    }

    const last = await this.prisma.contentVersion.findFirst({
      where: { contentId: id },
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true },
    });
    const version = await this.prisma.contentVersion.create({
      data: {
        contentId: id,
        versionNumber: (last?.versionNumber ?? 0) + 1,
        body: res.text,
        aiProvider: res.provider,
        aiModel: res.model,
        tokensUsed: Math.round(res.tokensUsed),
      },
    });
    await this.prisma.content.update({
      where: { id },
      data: {
        currentVersionId: version.id,
        status: 'GENERATED',
      },
    });
    return { mode: dto.mode, output: res.text, version, ai: res };
  }

  /** Tạo hàng loạt bài viết với góc tiếp cận khác nhau */
  async bulkGenerate(
    organizationId: string,
    userId: string,
    dto: {
      topic: string;
      count: number;
      brandId?: string;
      campaignId?: string;
      tone?: string;
    },
  ) {
    if (!dto.topic?.trim()) {
      throw new BadRequestException('Chủ đề không được để trống');
    }
    const count = Math.min(Math.max(dto.count ?? 5, 1), 30);
    const created: { id: string; title: string }[] = [];

    for (let i = 0; i < count; i++) {
      const angle = BULK_ANGLES[i % BULK_ANGLES.length];
      const title = `${dto.topic.trim()} — #${i + 1} (${angle.split('(')[0].trim()})`;
      const prompt = [
        `Chủ đề chính: ${dto.topic.trim()}`,
        `Góc tiếp cận riêng cho bài #${i + 1}: ${angle}.`,
        dto.tone ? `Giọng văn: ${dto.tone}.` : '',
        'Hãy viết bài hoàn toàn độc lập với tiêu đề, hook mở đầu, nội dung và CTA riêng biệt.',
      ]
        .filter(Boolean)
        .join('\n');

      const content = await this.prisma.content.create({
        data: {
          organizationId,
          userId,
          brandId: dto.brandId || undefined,
          campaignId: dto.campaignId || undefined,
          title,
          prompt,
          status: 'GENERATING',
        },
      });
      await this.generateQueue.add(
        'generate',
        {
          contentId: content.id,
          organizationId,
          brandId: dto.brandId || undefined,
          prompt,
          variantsCount: 1,
          temperature: 0.8,
        },
        { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
      );
      created.push({ id: content.id, title: content.title });
    }

    await this.audit.log({
      organizationId,
      userId,
      action: 'CONTENT_BULK_GENERATE',
      target: `count:${count}`,
      metadata: { topic: dto.topic, count },
    });

    return { count: created.length, items: created };
  }

  /** Gửi duyệt nội dung -> NEEDS_REVIEW + tạo Notification */
  async submitApproval(organizationId: string, id: string, userId: string) {
    const content = await this.ensureOwned(organizationId, id);
    const updated = await this.prisma.content.update({
      where: { id },
      data: { status: 'NEEDS_REVIEW', rejectedReason: null },
    });
    await this.notifications.createInApp({
      organizationId,
      type: 'APPROVAL_REQUESTED',
      title: 'Bài viết chờ phê duyệt',
      message: `Bài viết "${content.title}" vừa được gửi để kiểm duyệt.`,
      resourceType: 'content',
      resourceId: id,
    });
    await this.audit.log({
      organizationId,
      userId,
      action: 'CONTENT_SUBMITTED_APPROVAL',
      target: `content:${id}`,
    });
    return updated;
  }

  async approveContent(organizationId: string, id: string, approverId: string) {
    const content = await this.ensureOwned(organizationId, id);
    const updated = await this.prisma.content.update({
      where: { id },
      data: {
        status: 'APPROVED',
        approvedAt: new Date(),
        approvedBy: approverId,
        rejectedReason: null,
      },
    });
    await this.notifications.createInApp({
      organizationId,
      type: 'CONTENT_APPROVED',
      title: 'Bài viết đã được duyệt',
      message: `Bài viết "${content.title}" đã được phê duyệt và sẵn sàng xuất bản.`,
      resourceType: 'content',
      resourceId: id,
    });
    await this.audit.log({
      organizationId,
      userId: approverId,
      action: 'CONTENT_APPROVED',
      target: `content:${id}`,
    });
    return updated;
  }

  async rejectContent(
    organizationId: string,
    id: string,
    approverId: string,
    reason?: string,
  ) {
    const content = await this.ensureOwned(organizationId, id);
    const updated = await this.prisma.content.update({
      where: { id },
      data: {
        status: 'REJECTED',
        approvedBy: approverId,
        rejectedReason: reason ?? 'Cần chỉnh sửa lại nội dung',
      },
    });
    await this.notifications.createInApp({
      organizationId,
      type: 'CONTENT_REJECTED',
      title: 'Bài viết bị từ chối',
      message: `Bài viết "${content.title}" bị từ chối: ${reason ?? 'Cần chỉnh sửa lại'}`,
      resourceType: 'content',
      resourceId: id,
    });
    await this.audit.log({
      organizationId,
      userId: approverId,
      action: 'CONTENT_REJECTED',
      target: `content:${id}`,
      metadata: { reason },
    });
    return updated;
  }

  async getVariants(organizationId: string, id: string) {
    await this.ensureOwned(organizationId, id);
    return this.prisma.contentVariant.findMany({
      where: { contentId: id },
      orderBy: { variantNumber: 'asc' },
    });
  }

  async selectVariant(
    organizationId: string,
    contentId: string,
    variantId: string,
  ) {
    await this.ensureOwned(organizationId, contentId);
    const variant = await this.prisma.contentVariant.findUnique({
      where: { id: variantId },
    });
    if (!variant || variant.contentId !== contentId) {
      throw new NotFoundException('Không tìm thấy variant');
    }
    const last = await this.prisma.contentVersion.findFirst({
      where: { contentId },
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true },
    });
    const version = await this.prisma.contentVersion.create({
      data: {
        contentId,
        versionNumber: (last?.versionNumber ?? 0) + 1,
        body: variant.body,
        aiProvider: 'variant-select',
        aiModel: `variant-${variant.variantNumber}`,
      },
    });
    await this.prisma.content.update({
      where: { id: contentId },
      data: { currentVersionId: version.id },
    });
    return version;
  }

  async getVersions(organizationId: string, id: string) {
    await this.ensureOwned(organizationId, id);
    return this.prisma.contentVersion.findMany({
      where: { contentId: id },
      orderBy: { versionNumber: 'desc' },
    });
  }

  async restoreVersion(
    organizationId: string,
    contentId: string,
    versionId: string,
  ) {
    await this.ensureOwned(organizationId, contentId);
    const source = await this.prisma.contentVersion.findUnique({
      where: { id: versionId },
    });
    if (!source || source.contentId !== contentId) {
      throw new NotFoundException('Không tìm thấy version');
    }
    const last = await this.prisma.contentVersion.findFirst({
      where: { contentId },
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true },
    });
    const restored = await this.prisma.contentVersion.create({
      data: {
        contentId,
        versionNumber: (last?.versionNumber ?? 0) + 1,
        body: source.body,
        aiProvider: 'restore',
        aiModel: `restore-from-v${source.versionNumber}`,
      },
    });
    await this.prisma.content.update({
      where: { id: contentId },
      data: { currentVersionId: restored.id },
    });
    return restored;
  }
}
