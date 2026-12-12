import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { Queue } from 'bull';
import { InjectQueue } from '@nestjs/bull';
import { Inject } from '@nestjs/common';
import type { StorageProvider } from '../storage/storage.interface';
import { FFmpegService } from '../media-processing/ffmpeg.service';
import {
  GenerateImageDto,
  ListImageDto,
  TransformImageDto,
} from './image.dto';
import { resolveStorageRoot } from '@ama/shared';
import * as crypto from 'crypto';
import * as path from 'path';

const ASPECT_DIMENSIONS: Record<string, { width: number; height: number }> = {
  '1:1': { width: 1024, height: 1024 },
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '4:5': { width: 896, height: 1120 },
  '4:3': { width: 1024, height: 768 },
  '3:4': { width: 768, height: 1024 },
};

@Injectable()
export class ImageService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('image.generate') private readonly generateQueue: Queue,
    @Inject('StorageProvider') private readonly storage: StorageProvider,
    private readonly ffmpeg: FFmpegService,
  ) {}

  async list(organizationId: string, params: ListImageDto) {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 20, 100);
    const where: Record<string, unknown> = { organizationId, type: 'IMAGE' };
    if (params.status) where['status'] = params.status;

    const [items, total] = await Promise.all([
      this.prisma.mediaAsset.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { variants: { orderBy: { variantNumber: 'desc' } }, provenance: true },
      }),
      this.prisma.mediaAsset.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async detail(organizationId: string, id: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, organizationId, type: 'IMAGE' },
      include: { variants: { orderBy: { variantNumber: 'desc' } }, provenance: true },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy ảnh');
    return asset;
  }

  async generate(organizationId: string, dto: GenerateImageDto) {
    if (!dto.prompt || !dto.prompt.trim()) {
      throw new BadRequestException('Prompt không được để trống');
    }
    if (dto.prompt.length > 2000) {
      throw new BadRequestException('Prompt quá dài (tối đa 2000 ký tự)');
    }
    const variantsCount = Math.min(Math.max(dto.variantsCount ?? 2, 1), 4);
    const dims = ASPECT_DIMENSIONS[dto.aspectRatio ?? '1:1'] ?? {
      width: 1024,
      height: 1024,
    };

    const asset = await this.prisma.mediaAsset.create({
      data: {
        organizationId,
        brandId: dto.brandId || undefined,
        type: 'IMAGE',
        status: 'GENERATING',
        prompt: dto.prompt,
      },
    });
    const job = await this.generateQueue.add(
      'generate',
      {
        mediaAssetId: asset.id,
        organizationId,
        prompt: dto.prompt,
        variantsCount,
        aspectRatio: dto.aspectRatio ?? '1:1',
        width: dims.width,
        height: dims.height,
      },
      { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
    );
    return { asset, jobId: String(job.id) };
  }

  async upload(
    organizationId: string,
    file: {
      buffer: Buffer;
      originalname: string;
      mimetype: string;
      size: number;
    },
  ) {
    if (!file) throw new BadRequestException('Thiếu file upload');
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.mimetype)) {
      throw new BadRequestException(
        'Chỉ hỗ trợ ảnh JPG, PNG, WEBP, GIF',
      );
    }
    if (file.size > 20 * 1024 * 1024) {
      throw new BadRequestException('Kích thước ảnh tối đa 20MB');
    }

    const asset = await this.prisma.mediaAsset.create({
      data: {
        organizationId,
        type: 'IMAGE',
        status: 'GENERATED',
        title: file.originalname,
        prompt: null,
      },
    });
    const ext = file.originalname.includes('.')
      ? file.originalname.split('.').pop()!.toLowerCase()
      : 'jpg';
    const storagePath = `images/${new Date().getFullYear()}/${asset.id}-${crypto
      .randomBytes(4)
      .toString('hex')}.${ext}`;
    const saved = await this.storage.save(file.buffer, storagePath);
    const dims = await this.ffmpeg.getImageDimensions(saved.path);

    const variant = await this.prisma.mediaVariant.create({
      data: {
        mediaAssetId: asset.id,
        variantNumber: 1,
        storagePath,
        fileName: file.originalname,
        mimeType: file.mimetype,
        fileSize: file.size,
        width: dims.width,
        height: dims.height,
        format: ext,
        aiProvider: 'upload',
        aiModel: 'upload',
      },
    });
    await this.prisma.mediaAsset.update({
      where: { id: asset.id },
      data: { currentVariantId: variant.id, status: 'GENERATED' },
    });
    await this.prisma.mediaProvenance.create({
      data: {
        assetId: asset.id,
        source: 'upload',
        aiProvider: 'upload',
        aiModel: 'upload',
      },
    });
    return this.detail(organizationId, asset.id);
  }

  async transform(
    organizationId: string,
    id: string,
    dto: TransformImageDto,
  ) {
    const asset = await this.detail(organizationId, id);
    const baseVariant =
      asset.variants.find((v) => v.id === asset.currentVariantId) ??
      asset.variants[0];
    if (!baseVariant) {
      throw new BadRequestException('Ảnh chưa có variant gốc để chỉnh sửa');
    }

    const root = resolveStorageRoot();
    const inputPath = path.resolve(root, baseVariant.storagePath);
    const outFormat = dto.format ?? 'jpg';
    const fileName = `edited-${crypto.randomBytes(3).toString('hex')}.${outFormat}`;
    const relOut = `images/${asset.id}/${fileName}`;
    const outputPath = path.resolve(root, relOut);

    const result = await this.ffmpeg.transformImage(inputPath, outputPath, {
      width: dto.width,
      height: dto.height,
      format: outFormat,
      quality: dto.quality,
      watermarkText: dto.watermarkText,
    });

    const nextNum =
      Math.max(0, ...asset.variants.map((v) => v.variantNumber)) + 1;
    const variant = await this.prisma.mediaVariant.create({
      data: {
        mediaAssetId: asset.id,
        variantNumber: nextNum,
        storagePath: relOut,
        fileName,
        mimeType:
          outFormat === 'png'
            ? 'image/png'
            : outFormat === 'webp'
              ? 'image/webp'
              : 'image/jpeg',
        fileSize: result.fileSize,
        width: result.width,
        height: result.height,
        format: outFormat,
        aiProvider: 'ffmpeg-edit',
        aiModel: 'ffmpeg',
      },
    });
    await this.prisma.mediaAsset.update({
      where: { id: asset.id },
      data: { currentVariantId: variant.id },
    });
    return this.detail(organizationId, id);
  }

  async remove(organizationId: string, id: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, organizationId },
      include: { variants: true },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy ảnh');
    for (const v of asset.variants) {
      await this.storage.delete(v.storagePath);
    }
    await this.prisma.mediaAsset.delete({ where: { id } });
    return { success: true };
  }
}
