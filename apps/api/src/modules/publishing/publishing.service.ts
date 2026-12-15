import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { Queue } from 'bull';
import { InjectQueue } from '@nestjs/bull';
import { CreateChannelDto, CreateJobDto, ListJobsDto } from './publishing.dto';
import {
  pickProxy,
  encryptSecret,
  decryptSecret,
  maskSecret,
} from '@ama/shared';

interface ChannelConfigShape {
  pageId?: string;
  accessToken?: string;
  groupId?: string;
  pageName?: string;
}

@Injectable()
export class PublishingService {
  private readonly logger = new Logger(PublishingService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('publishing.publish') private readonly publishQueue: Queue,
  ) {}

  private sanitizeChannel<T extends { config?: unknown }>(ch: T) {
    const cfg = (ch.config ?? {}) as ChannelConfigShape;
    return {
      ...ch,
      config: {
        pageId: cfg.pageId ?? null,
        groupId: cfg.groupId ?? null,
        pageName: cfg.pageName ?? null,
        hasAccessToken: Boolean(cfg.accessToken),
        accessTokenMasked: maskSecret(cfg.accessToken),
      },
    };
  }

  private encryptConfig(cfg?: Record<string, unknown>): Record<string, unknown> {
    if (!cfg) return {};
    const copy: Record<string, unknown> = { ...cfg };
    if (typeof copy['accessToken'] === 'string' && copy['accessToken'].trim()) {
      copy['accessToken'] = encryptSecret(copy['accessToken'].trim());
    }
    return copy;
  }

  /** Danh sách channel của org (ẩn token bí mật) */
  async getChannels(organizationId: string) {
    const rows = await this.prisma.publishingChannel.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.sanitizeChannel(r));
  }

  /** Tạo channel — mã hóa accessToken trước khi lưu DB */
  async createChannel(organizationId: string, dto: CreateChannelDto) {
    const created = await this.prisma.publishingChannel.create({
      data: {
        organizationId,
        name: dto.name,
        type: dto.type,
        config: this.encryptConfig(dto.config) as object,
        status: 'DISCONNECTED',
      },
    });
    return this.sanitizeChannel(created);
  }

  /** Cập nhật channel config/name */
  async updateChannel(
    organizationId: string,
    id: string,
    dto: { name?: string; config?: Record<string, unknown> },
  ) {
    const existing = await this.prisma.publishingChannel.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy channel');
    const prevCfg = (existing.config ?? {}) as Record<string, unknown>;
    const nextCfg = dto.config
      ? this.encryptConfig({ ...prevCfg, ...dto.config })
      : prevCfg;
    const updated = await this.prisma.publishingChannel.update({
      where: { id },
      data: {
        name: dto.name ?? existing.name,
        config: nextCfg as object,
      },
    });
    return this.sanitizeChannel(updated);
  }

  async deleteChannel(organizationId: string, id: string) {
    const channel = await this.prisma.publishingChannel.findFirst({
      where: { id, organizationId },
    });
    if (!channel) throw new NotFoundException('Không tìm thấy channel');
    await this.prisma.publishingChannel.delete({ where: { id } });
    return { success: true };
  }

  /**
   * Test connection THỰC TẾ: Facebook → GET /{pageId}?fields=name,tasks&access_token
   */
  async testChannel(organizationId: string, id: string) {
    const channel = await this.prisma.publishingChannel.findFirst({
      where: { id, organizationId },
    });
    if (!channel) throw new NotFoundException('Không tìm thấy channel');

    let ok = false;
    let message = '';
    if (channel.type === 'facebook') {
      const cfg = (channel.config ?? {}) as ChannelConfigShape;
      const accessToken = cfg.accessToken ? decryptSecret(cfg.accessToken) : '';
      if (!accessToken || !cfg.pageId) {
        throw new BadRequestException(
          'Facebook channel cần config { pageId, accessToken } (Page Access Token)',
        );
      }
      const gv =
        (process.env as Record<string, string | undefined>)[
          'FACEBOOK_GRAPH_VERSION'
        ] ?? 'v21.0';
      const proxyNote = pickProxy() ? ' (qua rotating proxy)' : '';
      try {
        const res = await fetch(
          `https://graph.facebook.com/${gv}/${encodeURIComponent(cfg.pageId)}?fields=name,id&access_token=${encodeURIComponent(accessToken)}`,
          { signal: AbortSignal.timeout(15000) },
        );
        const json = (await res.json()) as {
          id?: string;
          name?: string;
          error?: { message: string };
        };
        if (res.ok && !json.error) {
          ok = true;
          message = `Kết nối Facebook Page thành công: ${json.name ?? cfg.pageId}${proxyNote}`;
          await this.prisma.publishingChannel.update({
            where: { id },
            data: {
              config: { ...cfg, pageName: json.name ?? cfg.pageName } as object,
            },
          });
        } else {
          message = `Facebook Graph API lỗi: ${json.error?.message ?? res.status}`;
        }
      } catch (err) {
        message = `Không kết nối được Graph API: ${err}`;
      }
    } else if (channel.type === 'mock') {
      ok = true;
      message = `Kênh thử nghiệm (${channel.name}) sẵn sàng (mock mode)`;
    } else {
      message = `Chưa cấu hình adapter cho kênh ${channel.type}`;
    }

    await this.prisma.publishingChannel.update({
      where: { id },
      data: {
        status: ok ? 'CONNECTED' : 'DISCONNECTED',
        lastTestAt: new Date(),
      },
    });
    return { success: ok, message };
  }

  /** Danh sách job: pagination + filter status */
  async getJobs(organizationId: string, params: ListJobsDto) {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 20, 100);
    const where: Record<string, unknown> = { organizationId };
    if (params.status) where['status'] = params.status;

    const [items, total] = await Promise.all([
      this.prisma.publishingJob.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          channel: { select: { id: true, name: true, type: true, status: true } },
          content: { select: { id: true, title: true, status: true } },
          results: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
      this.prisma.publishingJob.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async getJob(organizationId: string, id: string) {
    const job = await this.prisma.publishingJob.findFirst({
      where: { id, organizationId },
      include: {
        channel: true,
        content: {
          include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
        },
        results: true,
      },
    });
    if (!job) throw new NotFoundException('Không tìm thấy job');
    return {
      ...job,
      channel: this.sanitizeChannel(job.channel),
    };
  }

  /** Tạo publishing job (chống trùng lặp đang pending/processing) */
  async createJob(organizationId: string, dto: CreateJobDto) {
    const channel = await this.prisma.publishingChannel.findFirst({
      where: { id: dto.channelId, organizationId },
    });
    if (!channel) throw new NotFoundException('Không tìm thấy channel');
    const content = await this.prisma.content.findFirst({
      where: { id: dto.contentId, organizationId },
    });
    if (!content) throw new NotFoundException('Không tìm thấy content');

    // Duplicate prevention: prevent double-click creating identical pending/processing job
    const duplicate = await this.prisma.publishingJob.findFirst({
      where: {
        organizationId,
        contentId: dto.contentId,
        channelId: dto.channelId,
        status: { in: ['PENDING', 'PROCESSING'] },
      },
    });
    if (duplicate) {
      return this.getJob(organizationId, duplicate.id);
    }

    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    const job = await this.prisma.publishingJob.create({
      data: {
        organizationId,
        contentId: dto.contentId,
        channelId: dto.channelId,
        scheduledAt,
        priority: dto.priority ?? 0,
      },
      include: {
        channel: { select: { id: true, name: true, type: true, status: true } },
        content: { select: { id: true, title: true, status: true } },
      },
    });

    // If scheduled in the future, schedule delayed BullMQ job automatically!
    if (scheduledAt && scheduledAt.getTime() > Date.now()) {
      const delayMs = scheduledAt.getTime() - Date.now();
      await this.publishQueue.add(
        'publish',
        { publishingJobId: job.id },
        {
          delay: delayMs,
          jobId: `pub-${job.id}`,
          attempts: 2,
          backoff: { type: 'exponential', delay: 3000 },
        },
      );
    }

    return job;
  }

  /** Bulk publishing across multiple contents & channels with staggered interval */
  async createBulkJobs(
    organizationId: string,
    dto: {
      contentIds: string[];
      channelIds: string[];
      scheduledAt?: string;
      publishNow?: boolean;
      intervalMinutes?: number;
    },
  ) {
    if (!dto.contentIds?.length || !dto.channelIds?.length) {
      throw new BadRequestException('Cần chọn ít nhất 1 bài viết và 1 kênh');
    }
    const baseTime = dto.scheduledAt ? new Date(dto.scheduledAt).getTime() : Date.now();
    const stepMs = Math.max(0, dto.intervalMinutes ?? 15) * 60_000;
    const created: unknown[] = [];
    let idx = 0;
    for (const contentId of dto.contentIds) {
      for (const channelId of dto.channelIds) {
        const scheduledIso =
          !dto.publishNow && (dto.scheduledAt || idx > 0)
            ? new Date(baseTime + idx * stepMs).toISOString()
            : undefined;
        const job = await this.createJob(organizationId, {
          contentId,
          channelId,
          scheduledAt: scheduledIso,
        });
        if (dto.publishNow && idx === 0) {
          await this.publishJob(organizationId, (job as { id: string }).id);
        }
        created.push(job);
        idx++;
      }
    }
    return { count: created.length, jobs: created };
  }

  /** Reschedule job (used by Calendar) */
  async rescheduleJob(
    organizationId: string,
    id: string,
    scheduledAt: string | null,
  ) {
    const job = await this.prisma.publishingJob.findFirst({
      where: { id, organizationId },
    });
    if (!job) throw new NotFoundException('Không tìm thấy job');
    if (job.status === 'PUBLISHED') {
      throw new BadRequestException('Bài đã đăng không thể đổi lịch');
    }
    const nextDate = scheduledAt ? new Date(scheduledAt) : null;
    const updated = await this.prisma.publishingJob.update({
      where: { id },
      data: { scheduledAt: nextDate },
      include: {
        channel: { select: { id: true, name: true, type: true, status: true } },
        content: { select: { id: true, title: true, status: true } },
      },
    });
    if (nextDate && nextDate.getTime() > Date.now() && updated.status === 'PENDING') {
      await this.publishQueue.add(
        'publish',
        { publishingJobId: updated.id },
        {
          delay: nextDate.getTime() - Date.now(),
          attempts: 2,
          backoff: { type: 'exponential', delay: 3000 },
        },
      );
    }
    return updated;
  }

  /** Trigger worker publish ngay */
  async publishJob(organizationId: string, id: string) {
    const job = await this.prisma.publishingJob.findFirst({
      where: { id, organizationId },
    });
    if (!job) throw new NotFoundException('Không tìm thấy job');
    if (job.status === 'PUBLISHED') {
      throw new BadRequestException('Job đã được đăng');
    }
    if (job.status === 'PROCESSING') {
      throw new BadRequestException('Job đang xử lý');
    }

    await this.prisma.publishingJob.update({
      where: { id },
      data: { status: 'PROCESSING', error: null },
    });
    const queued = await this.publishQueue.add(
      'publish',
      { publishingJobId: id },
      { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
    );
    return { jobId: String(queued.id), status: 'PROCESSING' };
  }

  /** Retry failed or cancelled job */
  async retryJob(organizationId: string, id: string) {
    const job = await this.prisma.publishingJob.findFirst({
      where: { id, organizationId },
    });
    if (!job) throw new NotFoundException('Không tìm thấy job');
    if (job.status === 'PUBLISHED') {
      throw new BadRequestException('Job đã được đăng thành công');
    }
    if (job.status === 'PROCESSING') {
      throw new BadRequestException('Job đang xử lý');
    }
    await this.prisma.publishingJob.update({
      where: { id },
      data: { status: 'PROCESSING', error: null },
    });
    const queued = await this.publishQueue.add(
      'publish',
      { publishingJobId: id },
      { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
    );
    return { jobId: String(queued.id), status: 'PROCESSING' };
  }

  /** Cancel job pending */
  async cancelJob(organizationId: string, id: string) {
    const job = await this.prisma.publishingJob.findFirst({
      where: { id, organizationId },
    });
    if (!job) throw new NotFoundException('Không tìm thấy job');
    if (job.status === 'PUBLISHED') {
      throw new BadRequestException('Job đã đăng, không thể hủy');
    }
    return this.prisma.publishingJob.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });
  }

  /**
   * Create publishing job from discovered website content.
   * Integrates website discovery into publishing flow.
   */
  async createPublishingJobFromDiscovered({
    websiteId,
    contentId,
    userId,
    channelId,
  }: {
    websiteId: string;
    contentId: string;
    userId: string;
    channelId?: string;
  }) {
    // Verify content exists and belongs to user's organization
    const content = await this.prisma.content.findFirst({
      where: { id: contentId },
      include: { organization: true },
    });
    if (!content) throw new NotFoundException('Không tìm thấy content');

    const organizationId = content.organizationId;

    // Verify website exists
    const website = await this.prisma.externalWebsite.findFirst({
      where: { id: websiteId, organizationId },
    });
    if (!website) throw new NotFoundException('Không tìm thấy website đã khám phá');

    // Determine channel - use provided channel or find a default one
    let targetChannelId = channelId;
    if (!targetChannelId) {
      const defaultChannel = await this.prisma.publishingChannel.findFirst({
        where: { organizationId },
        orderBy: { createdAt: 'asc' },
      });
      if (!defaultChannel) {
        throw new BadRequestException('Không có kênh xuất bản nào để đăng nội dung');
      }
      targetChannelId = defaultChannel.id;
    }

    // Create publishing job with idempotency key based on content + channel
    const idempotencyKey = `discovered-${websiteId}-${contentId}-${targetChannelId}`;

    // Check for existing job with same idempotency key
    const existing = await this.prisma.publishingJob.findFirst({
      where: { idempotencyKey },
    });
    if (existing) {
      return this.getJob(organizationId, existing.id);
    }

    const job = await this.prisma.publishingJob.create({
      data: {
        organizationId,
        contentId,
        channelId: targetChannelId,
        idempotencyKey,
        status: 'PENDING',
        priority: 0,
      },
      include: {
        channel: { select: { id: true, name: true, type: true, status: true } },
        content: { select: { id: true, title: true, status: true } },
      },
    });

    // Enqueue job for immediate publishing
    await this.publishJob(organizationId, job.id);

    return job;
  }
}
