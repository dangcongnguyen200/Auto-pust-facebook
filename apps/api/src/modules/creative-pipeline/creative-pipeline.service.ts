import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { Queue } from 'bull';
import { InjectQueue } from '@nestjs/bull';
import { pickAutoTopic } from '@ama/shared';
import {
  RunCreativePipelineDto,
  AutoContentDto,
  ScheduleCreativePipelineDto,
  CreateClassifiedDestinationDto,
  CreateClassifiedListingDto,
  CreateFacebookGroupDestinationDto,
  CreateFacebookGroupJobDto,
} from './creative-pipeline.dto';
import { getDestinationAdapter } from './destination-adapter';

/**
 * Creative Pipeline: nối 6 chức năng AI Creative Studio thành dây chuyền
 * Content Studio -> Image Studio -> Image to Video (Video Studio)
 * -> Video to Image (thumbnail) -> Media Library -> Publishing chờ duyệt.
 * Phần điều phối từng khâu nằm ở worker queue `creative.pipeline`.
 */
@Injectable()
export class CreativePipelineService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('creative.pipeline') private readonly pipelineQueue: Queue,
    @InjectQueue('content.generate') private readonly contentQueue: Queue,
    @InjectQueue('publishing.publish') private readonly publishQueue: Queue,
  ) {}

  private async resolveBrand(organizationId: string, brandId?: string) {
    if (brandId) {
      const brand = await this.prisma.brand.findFirst({
        where: { id: brandId, organizationId },
      });
      if (!brand) throw new NotFoundException('Không tìm thấy brand');
      return brand;
    }
    return this.prisma.brand.findFirst({
      where: { organizationId },
      orderBy: { createdAt: 'asc' },
    });
  }

  private async recentTitles(organizationId: string, brandId?: string) {
    const rows = await this.prisma.content.findMany({
      where: { organizationId, ...(brandId ? { brandId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { title: true },
    });
    return rows.map((r) => r.title);
  }

  /**
   * Content Studio viết bài tự động: hệ thống tự chọn chủ đề theo brand
   * (voiceConfig.topics / industry / mô tả) nếu người dùng không nhập gì,
   * tạo content rồi đẩy vào queue content.generate như luồng thường.
   */
  async autoContent(
    organizationId: string,
    userId: string,
    dto: AutoContentDto,
  ) {
    const brand = await this.resolveBrand(organizationId, dto.brandId);
    const count = Math.min(Math.max(dto.count ?? 1, 1), 10);
    const recent = await this.recentTitles(organizationId, brand?.id);
    const items: {
      contentId: string;
      title: string;
      topic: string;
      angle: string;
      topicSource: string;
      jobId: string;
    }[] = [];

    for (let i = 0; i < count; i++) {
      const picked = pickAutoTopic({
        brand,
        topic: count === 1 ? dto.topic : undefined,
        topicPool: dto.topicPool,
        recentTitles: [...recent, ...items.map((x) => x.title)],
        seed: Math.floor(Date.now() / 1000) + i * 131,
      });
      const content = await this.prisma.content.create({
        data: {
          organizationId,
          userId,
          brandId: brand?.id,
          campaignId: dto.campaignId || undefined,
          title: picked.title,
          prompt: picked.prompt,
          status: 'GENERATING',
          aiMetadata: {
            autoContent: {
              topic: picked.topic,
              angle: picked.angle,
              topicSource: picked.source,
              createdAt: new Date().toISOString(),
            },
          } as object,
        },
      });
      const job = await this.contentQueue.add(
        'generate',
        {
          contentId: content.id,
          organizationId,
          brandId: brand?.id,
          prompt: picked.prompt,
          variantsCount: 1,
          temperature: 0.7,
        },
        { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
      );
      items.push({
        contentId: content.id,
        title: content.title,
        topic: picked.topic,
        angle: picked.angle,
        topicSource: picked.source,
        jobId: String(job.id),
      });
    }
    return { count: items.length, brandId: brand?.id ?? null, items };
  }

  /** Chạy pipeline khép kín cho 1 bài: tạo content rồi giao worker điều phối. */
  async run(
    organizationId: string,
    userId: string,
    dto: RunCreativePipelineDto,
  ) {
    const brand = await this.resolveBrand(organizationId, dto.brandId);
    const recent = await this.recentTitles(organizationId, brand?.id);
    const picked = pickAutoTopic({
      brand,
      topic: dto.topic,
      topicPool: dto.topicPool,
      recentTitles: recent,
    });

    const content = await this.prisma.content.create({
      data: {
        organizationId,
        userId,
        brandId: brand?.id,
        campaignId: dto.campaignId || undefined,
        title: picked.title,
        prompt: picked.prompt,
        status: 'DRAFT',
        aiMetadata: {
          pipeline: {
            status: 'QUEUED',
            topic: picked.topic,
            angle: picked.angle,
            topicSource: picked.source,
            imagePrompt: picked.imagePrompt,
            steps: [],
            queuedAt: new Date().toISOString(),
          },
        } as object,
      },
    });

    const job = await this.pipelineQueue.add(
      'run',
      {
        contentId: content.id,
        organizationId,
        userId,
        brandId: brand?.id,
        channelId: dto.channelId,
        aspectRatio: dto.aspectRatio ?? '9:16',
        withImage: dto.withImage ?? true,
        withVideo: dto.withVideo ?? true,
        withThumbnail: dto.withThumbnail ?? true,
        createPublishingJob: dto.createPublishingJob ?? true,
      },
      { attempts: 1 },
    );

    return {
      contentId: content.id,
      title: content.title,
      topic: picked.topic,
      angle: picked.angle,
      topicSource: picked.source,
      pipelineJobId: String(job.id),
      status: 'QUEUED',
    };
  }

  /**
   * Lịch tự động: đăng ký repeatable job để pipeline tự chạy theo chu kỳ
   * mà không cần người dùng bấm. Mỗi lần chạy worker tự chọn chủ đề mới.
   */
  async schedule(
    organizationId: string,
    userId: string,
    dto: ScheduleCreativePipelineDto,
  ) {
    const brand = await this.resolveBrand(organizationId, dto.brandId);
    const everyMs = dto.everyMinutes * 60_000;
    const jobId = `creative-schedule-${organizationId}-${brand?.id ?? 'default'}`;
    const job = await this.pipelineQueue.add(
      'run',
      {
        scheduled: true,
        organizationId,
        userId,
        brandId: brand?.id,
        campaignId: dto.campaignId,
        topicPool: dto.topicPool,
        channelId: dto.channelId,
        aspectRatio: dto.aspectRatio ?? '9:16',
        withImage: dto.withImage ?? true,
        withVideo: dto.withVideo ?? true,
        withThumbnail: dto.withThumbnail ?? true,
        createPublishingJob: dto.createPublishingJob ?? true,
      },
      { jobId, repeat: { every: everyMs } },
    );
    return {
      scheduleId: jobId,
      everyMinutes: dto.everyMinutes,
      brandId: brand?.id ?? null,
      nextJobId: String(job.id),
    };
  }

  async unschedule(organizationId: string, brandId?: string) {
    const brand = await this.resolveBrand(organizationId, brandId);
    const jobId = `creative-schedule-${organizationId}-${brand?.id ?? 'default'}`;
    const repeatables = await this.pipelineQueue.getRepeatableJobs();
    let removed = 0;
    for (const r of repeatables) {
      if (r.id === jobId || r.key.includes(jobId)) {
        await this.pipelineQueue.removeRepeatableByKey(r.key);
        removed++;
      }
    }
    if (removed === 0) {
      throw new BadRequestException('Không có lịch pipeline nào đang chạy cho brand này');
    }
    return { scheduleId: jobId, removed };
  }

  /** Trạng thái pipeline của 1 content + asset/job liên quan. */
  async status(organizationId: string, contentId: string) {
    const content = await this.prisma.content.findFirst({
      where: { id: contentId, organizationId },
      include: {
        versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
        mediaUsages: {
          include: { mediaAsset: { include: { variants: true } } },
        },
        publishingJobs: { orderBy: { createdAt: 'desc' } },
        qualityChecks: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!content) throw new NotFoundException('Không tìm thấy content');
    const metadata = (content.aiMetadata ?? {}) as Record<string, unknown>;
    return {
      contentId: content.id,
      title: content.title,
      contentStatus: content.status,
      pipeline: metadata['pipeline'] ?? null,
      latestVersion: content.versions[0] ?? null,
      media: content.mediaUsages.map((u) => ({
        role: u.role,
        assetId: u.mediaAssetId,
        type: u.mediaAsset.type,
        status: u.mediaAsset.status,
        title: u.mediaAsset.title,
        variants: u.mediaAsset.variants.map((v) => ({
          storagePath: v.storagePath,
          thumbnailPath: v.thumbnailPath,
          aiProvider: v.aiProvider,
          aiModel: v.aiModel,
          fileSize: v.fileSize,
        })),
      })),
      publishingJobs: content.publishingJobs,
      qualityCheck: content.qualityChecks[0] ?? null,
    };
  }
  // ===== Publishing Destinations: web rao vặt/marketplace (mock) =====

  async createClassifiedDestination(
    organizationId: string,
    dto: CreateClassifiedDestinationDto,
  ) {
    const channel = await this.prisma.publishingChannel.create({
      data: {
        organizationId,
        name: dto.name,
        type: 'classified_mock',
        status: 'CONNECTED',
        config: {
          platform: dto.platform ?? 'chotot-like',
          category: dto.category ?? null,
          region: dto.region ?? null,
          minIntervalMinutes: dto.minIntervalMinutes ?? 60,
          isMock: true,
          note: 'Adapter mock: chưa đăng thật lên nền tảng rao vặt, cần API chính thức hoặc browser-agent trên phiên của người dùng và tuân thủ điều khoản nền tảng',
        } as object,
      },
    });
    return channel;
  }

  /**
   * Chuyển content + media thành tin rao vặt theo template đích,
   * tạo publishing job ở trạng thái chờ duyệt (PENDING).
   * Giới hạn tần suất + chống trùng content/đích đang chờ.
   */
  async createClassifiedListing(
    organizationId: string,
    channelId: string,
    dto: CreateClassifiedListingDto,
  ) {
    const channel = await this.prisma.publishingChannel.findFirst({
      where: { id: channelId, organizationId },
    });
    if (!channel) throw new NotFoundException('Không tìm thấy đích đăng');
    if (channel.type !== 'classified_mock') {
      throw new BadRequestException(
        `Đích loại ${channel.type} không dùng template rao vặt mock`,
      );
    }
    const cfg = (channel.config ?? {}) as Record<string, unknown>;
    const minInterval = Number(cfg['minIntervalMinutes'] ?? 60);

    const duplicate = await this.prisma.publishingJob.findFirst({
      where: {
        organizationId,
        contentId: dto.contentId,
        channelId,
        status: { in: ['PENDING', 'PROCESSING'] },
      },
    });
    if (duplicate) {
      throw new BadRequestException(
        'Đã có tin đăng đang chờ/đang xử lý cho content này ở đích này (chống đăng trùng)',
      );
    }
    const lastJob = await this.prisma.publishingJob.findFirst({
      where: { organizationId, channelId },
      orderBy: { createdAt: 'desc' },
    });
    if (
      lastJob &&
      Date.now() - lastJob.createdAt.getTime() < minInterval * 60_000
    ) {
      throw new BadRequestException(
        `Giới hạn tần suất: đích này tối thiểu ${minInterval} phút/tin, vui lòng chờ`,
      );
    }

    const content = await this.prisma.content.findFirst({
      where: { id: dto.contentId, organizationId },
      include: {
        versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
        mediaUsages: {
          include: { mediaAsset: { include: { variants: true } } },
        },
      },
    });
    if (!content) throw new NotFoundException('Không tìm thấy content');

    const imagePaths: string[] = [];
    const videoPaths: string[] = [];
    for (const usage of content.mediaUsages) {
      const variant =
        usage.mediaAsset.variants.find(
          (v) => v.id === usage.mediaAsset.currentVariantId,
        ) ?? usage.mediaAsset.variants[0];
      if (!variant) continue;
      if (usage.mediaAsset.type === 'IMAGE') imagePaths.push(variant.storagePath);
      if (usage.mediaAsset.type === 'VIDEO') videoPaths.push(variant.storagePath);
    }

    const adapter = getDestinationAdapter('classified_mock');
    const listing = adapter.buildListing(String(cfg['platform'] ?? 'chotot-like'), {
      title: content.title,
      description:
        content.versions[0]?.body ??
        content.prompt,
      price: dto.price ?? null,
      category: dto.category ?? (cfg['category'] as string | undefined),
      region: dto.region ?? (cfg['region'] as string | undefined),
      contact: dto.contact,
      imagePaths,
      videoPaths,
    });

    const job = await this.prisma.publishingJob.create({
      data: {
        organizationId,
        contentId: content.id,
        channelId,
        status: 'PENDING',
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
        captionOverride: [
          listing.title,
          listing.price != null ? `Giá: ${listing.price.toLocaleString('vi-VN')}đ` : '',
          listing.category ? `Danh mục: ${listing.category}` : '',
          listing.region ? `Khu vực: ${listing.region}` : '',
          '',
          listing.description,
          listing.contact ? `Liên hệ: ${listing.contact}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        idempotencyKey: `classified-${content.id}-${channelId}-${Date.now()}`,
      },
    });

    const metadata = ((content.aiMetadata ?? {}) as Record<string, unknown>) || {};
    const listings = ((metadata['listings'] ?? {}) as Record<string, unknown>) || {};
    await this.prisma.content.update({
      where: { id: content.id },
      data: {
        aiMetadata: {
          ...metadata,
          listings: {
            ...listings,
            [job.id]: { ...listing, channelId, publishingJobId: job.id },
          },
        } as object,
      },
    });

    return { job, listing };
  }

  /** Duyệt tin rao vặt mock -> đưa vào hàng đợi đăng (worker gửi mock). */
  async approveClassifiedListing(organizationId: string, jobId: string) {
    const job = await this.prisma.publishingJob.findFirst({
      where: { id: jobId, organizationId },
      include: { channel: true },
    });
    if (!job) throw new NotFoundException('Không tìm thấy job đăng tin');
    if (job.channel.type !== 'classified_mock') {
      throw new BadRequestException('Job này không thuộc đích rao vặt mock');
    }
    if (job.status !== 'PENDING') {
      throw new BadRequestException(`Job đang ở trạng thái ${job.status}, không duyệt lại được`);
    }
    await this.prisma.publishingJob.update({
      where: { id: jobId },
      data: { status: 'PROCESSING' },
    });
    const queued = await this.publishQueue.add(
      'publish',
      { publishingJobId: jobId },
      { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
    );
    return { jobId, queueJobId: String(queued.id), status: 'PROCESSING', isMock: true };
  }

  /** Làm mới/đăng lại tin: tạo job chờ duyệt mới từ job cũ. */
  async refreshClassifiedListing(organizationId: string, jobId: string) {
    const old = await this.prisma.publishingJob.findFirst({
      where: { id: jobId, organizationId },
      include: { channel: true },
    });
    if (!old) throw new NotFoundException('Không tìm thấy job đăng tin');
    if (old.channel.type !== 'classified_mock') {
      throw new BadRequestException('Job này không thuộc đích rao vặt mock');
    }
    const job = await this.prisma.publishingJob.create({
      data: {
        organizationId,
        contentId: old.contentId,
        channelId: old.channelId,
        status: 'PENDING',
        captionOverride: old.captionOverride,
        idempotencyKey: `classified-refresh-${old.id}-${Date.now()}`,
      },
    });
    return { job, refreshOf: old.id, status: 'PENDING', note: 'Tin làm mới chờ duyệt lại' };
  }

  // ===== Facebook Group destination (mock executor) =====
  // Graph API đăng group bên thứ ba bị Meta thu hẹp/rất hạn chế;
  // không hứa đăng group bằng Page Access Token. Đường thật khả thi:
  // browser-agent trên phiên đăng nhập của chính người dùng hoặc
  // bán tự động có duyệt. Bản này chỉ cấu hình + lịch + mock executor.

  async createFacebookGroupDestination(
    organizationId: string,
    dto: CreateFacebookGroupDestinationDto,
  ) {
    if (!dto.groupId && !dto.groupUrl) {
      throw new BadRequestException('Cần groupId hoặc groupUrl của group người dùng là thành viên/admin');
    }
    return this.prisma.publishingChannel.create({
      data: {
        organizationId,
        name: dto.name,
        type: 'facebook_group_mock',
        status: 'CONNECTED',
        config: {
          groupId: dto.groupId ?? null,
          groupUrl: dto.groupUrl ?? null,
          timezone: dto.timezone ?? 'Asia/Bangkok',
          scheduleTimes: dto.scheduleTimes ?? [],
          minIntervalMinutes: dto.minIntervalMinutes ?? 240,
          isMock: true,
          executor: 'mock',
          note: 'Chưa đăng thật lên group; cần browser-agent trên phiên của người dùng hoặc thao tác bán tự động có duyệt',
        } as object,
      },
    });
  }

  async createFacebookGroupJob(
    organizationId: string,
    channelId: string,
    dto: CreateFacebookGroupJobDto,
  ) {
    const channel = await this.prisma.publishingChannel.findFirst({
      where: { id: channelId, organizationId },
    });
    if (!channel) throw new NotFoundException('Không tìm thấy group destination');
    if (channel.type !== 'facebook_group_mock') {
      throw new BadRequestException('Đích này không phải Facebook Group mock');
    }
    const cfg = (channel.config ?? {}) as Record<string, unknown>;
    const minInterval = Number(cfg['minIntervalMinutes'] ?? 240);

    const duplicate = await this.prisma.publishingJob.findFirst({
      where: {
        organizationId,
        contentId: dto.contentId,
        channelId,
        status: { in: ['PENDING', 'PROCESSING'] },
      },
    });
    if (duplicate) {
      throw new BadRequestException('Đã có job chờ đăng content này vào group này (chống trùng)');
    }
    const since = new Date(Date.now() - 24 * 3600_000);
    const sameContentGroupJobs = await this.prisma.publishingJob.count({
      where: {
        organizationId,
        contentId: dto.contentId,
        createdAt: { gte: since },
        channel: { type: 'facebook_group_mock' },
      },
    });
    if (sameContentGroupJobs >= 3) {
      throw new BadRequestException(
        'Chống spam: cùng một nội dung tối đa 3 group/ngày',
      );
    }
    const lastJob = await this.prisma.publishingJob.findFirst({
      where: { organizationId, channelId },
      orderBy: { createdAt: 'desc' },
    });
    if (lastJob && Date.now() - lastJob.createdAt.getTime() < minInterval * 60_000) {
      throw new BadRequestException(
        `Giới hạn tần suất group: tối thiểu ${minInterval} phút/bài`,
      );
    }
    const content = await this.prisma.content.findFirst({
      where: { id: dto.contentId, organizationId },
    });
    if (!content) throw new NotFoundException('Không tìm thấy content');

    const scheduledAt = dto.scheduledAt
      ? new Date(dto.scheduledAt)
      : new Date(Date.now() + 60_000);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new BadRequestException('scheduledAt không hợp lệ');
    }
    const job = await this.prisma.publishingJob.create({
      data: {
        organizationId,
        contentId: content.id,
        channelId,
        status: 'PENDING',
        scheduledAt,
        idempotencyKey: `fb-group-${content.id}-${channelId}-${scheduledAt.getTime()}`,
      },
    });
    const delay = Math.max(0, scheduledAt.getTime() - Date.now());
    const queued = await this.publishQueue.add(
      'publish',
      { publishingJobId: job.id },
      { delay, attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
    );
    return {
      job,
      queueJobId: String(queued.id),
      scheduledAt: scheduledAt.toISOString(),
      timezone: cfg['timezone'] ?? 'Asia/Bangkok',
      executor: 'mock',
      note: 'Đến giờ worker mock executor chuyển job sang đã gửi mock/sẵn sàng đăng, chưa đăng thật lên group',
    };
  }

}
