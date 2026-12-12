import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { Queue } from 'bull';
import { InjectQueue } from '@nestjs/bull';
import type { StorageProvider } from '../storage/storage.interface';
import {
  GenerateVideoDto,
  ImageToVideoDto,
  ListVideoDto,
} from './video.dto';

const VIDEO_DIMS: Record<string, { width: number; height: number }> = {
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '1:1': { width: 1024, height: 1024 },
};

@Injectable()
export class VideoService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('video.generate') private readonly generateQueue: Queue,
    @InjectQueue('video.fromImages') private readonly fromImagesQueue: Queue,
    @Inject('StorageProvider') private readonly storage: StorageProvider,
  ) {}

  async findAll(organizationId: string, params: ListVideoDto) {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 20, 100);
    const where = { organizationId, type: 'VIDEO' as const };
    const [items, total] = await Promise.all([
      this.prisma.mediaAsset.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          variants: true,
          videoScenes: { orderBy: { sceneNumber: 'asc' } },
          provenance: true,
        },
      }),
      this.prisma.mediaAsset.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async findOne(organizationId: string, id: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, organizationId, type: 'VIDEO' },
      include: {
        variants: true,
        videoScenes: { orderBy: { sceneNumber: 'asc' } },
        provenance: true,
      },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy video');
    return asset;
  }

  async generate(organizationId: string, dto: GenerateVideoDto) {
    if (!dto.prompt || !dto.prompt.trim()) {
      throw new BadRequestException('Prompt không được để trống');
    }
    if (dto.prompt.length > 2000) {
      throw new BadRequestException('Prompt quá dài (tối đa 2000 ký tự)');
    }
    const dims = VIDEO_DIMS[dto.aspectRatio ?? '16:9'] ?? {
      width: dto.width ?? 1280,
      height: dto.height ?? 720,
    };
    const duration = Math.min(Math.max(dto.duration ?? 10, 4), 170);
    const asset = await this.prisma.mediaAsset.create({
      data: {
        organizationId,
        type: 'VIDEO',
        status: 'GENERATING',
        prompt: dto.prompt,
      },
    });
    const job = await this.generateQueue.add(
      'generate',
      {
        assetId: asset.id,
        organizationId,
        prompt: dto.prompt,
        width: dto.width ?? dims.width,
        height: dto.height ?? dims.height,
        duration,
        fps: dto.fps ?? 24,
        scenes: dto.scenes,
      },
      { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
    );
    return { asset, jobId: String(job.id) };
  }

  /** Chuyển 1 hoặc nhiều ảnh từ Media Library thành video MP4 bằng FFmpeg Ken Burns */
  async fromImages(organizationId: string, dto: ImageToVideoDto) {
    if (!dto.imageAssetIds || dto.imageAssetIds.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất 1 hình ảnh');
    }
    const maxImages = Number(process.env['IMAGE_TO_VIDEO_MAX_IMAGES'] ?? 40);
    if (dto.imageAssetIds.length > maxImages) {
      throw new BadRequestException(
        `Tối đa ${maxImages} hình ảnh mỗi video`,
      );
    }

    const assets = await this.prisma.mediaAsset.findMany({
      where: {
        id: { in: dto.imageAssetIds },
        organizationId,
        type: 'IMAGE',
        status: 'GENERATED',
      },
      include: { variants: true },
    });
    const map = new Map(assets.map((a) => [a.id, a]));
    const orderedPaths: { assetId: string; storagePath: string }[] = [];
    for (const id of dto.imageAssetIds) {
      const a = map.get(id);
      const v = a?.variants.find((x) => x.id === a.currentVariantId) ?? a?.variants[0];
      if (!a || !v) {
        throw new BadRequestException(`Ảnh ${id} chưa sẵn sàng hoặc không tồn tại`);
      }
      orderedPaths.push({ assetId: a.id, storagePath: v.storagePath });
    }

    const dims = VIDEO_DIMS[dto.aspectRatio ?? '16:9'] ?? {
      width: 1280,
      height: 720,
    };
    const perImg = Math.min(Math.max(dto.durationPerImage ?? 4, 2), 15);

    // Thời lượng từng ảnh: ưu tiên perImageDurations, fallback durationPerImage.
    const durations = orderedPaths.map((_, i) => {
      const raw = dto.perImageDurations?.[i];
      return raw !== undefined && Number.isFinite(raw)
        ? Math.min(Math.max(raw, 1), 30)
        : perImg;
    });

    const transition = dto.transition ?? 'none';
    const transitionDuration =
      transition === 'none'
        ? 0
        : Math.min(Math.max(dto.transitionDuration ?? 0.6, 0.2), 2);

    // Xác định motion cho từng ảnh (hỗ trợ alternate/random).
    const baseMotions = ['zoom_in', 'zoom_out', 'pan_left', 'pan_right'];
    const motions = orderedPaths.map((_, i) => {
      const explicit = dto.motions?.[i] ?? dto.motion ?? 'zoom_in';
      if (explicit === 'alternate') return baseMotions[i % baseMotions.length];
      if (explicit === 'random') {
        return baseMotions[Math.floor(Math.random() * baseMotions.length)];
      }
      return explicit;
    });

    // Tổng thời lượng có trừ phần overlap của transition.
    const sumDuration = durations.reduce((a, b) => a + b, 0);
    const overlaps = transitionDuration * Math.max(0, orderedPaths.length - 1);
    const expectedDuration = Math.max(0.5, sumDuration - overlaps);

    const videoAsset = await this.prisma.mediaAsset.create({
      data: {
        organizationId,
        type: 'VIDEO',
        status: 'GENERATING',
        title: dto.title?.trim() || `Slideshow (${orderedPaths.length} ảnh)`,
        prompt:
          dto.title?.trim() ||
          `Image-to-Video (${orderedPaths.length} ảnh · ${transition} · ${expectedDuration.toFixed(1)}s)`,
      },
    });

    const job = await this.fromImagesQueue.add(
      'fromImages',
      {
        assetId: videoAsset.id,
        organizationId,
        images: orderedPaths,
        durations,
        motions,
        transition,
        transitionDuration,
        width: dims.width,
        height: dims.height,
        textOverlay: dto.textOverlay,
        subtitle: dto.subtitle,
        textPosition: dto.textPosition ?? 'bottom',
        textColor: dto.textColor ?? 'white',
        textSize: dto.textSize,
      },
      { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
    );
    return { asset: videoAsset, jobId: String(job.id) };
  }

  async remove(organizationId: string, id: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, organizationId },
      include: { variants: true },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy video');
    for (const v of asset.variants) {
      await this.storage.delete(v.storagePath);
    }
    await this.prisma.mediaAsset.delete({ where: { id } });
    return { success: true };
  }
}
