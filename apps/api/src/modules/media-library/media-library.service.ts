import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import type { StorageProvider } from '../storage/storage.interface';
import { FFmpegService } from '../media-processing/ffmpeg.service';
import { resolveStorageRoot } from '@ama/shared';
import * as crypto from 'crypto';
import * as path from 'path';
import {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  MAX_IMAGE_SIZE,
  MAX_VIDEO_SIZE,
  multerOptions,
  validateFileSecurity,
  validatePathSafety,
} from './media-upload.config';

@Injectable()
export class MediaLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject('StorageProvider') private readonly storage: StorageProvider,
    private readonly ffmpeg: FFmpegService,
  ) {}

  async findAll(
    organizationId: string,
    params: {
      page?: number;
      limit?: number;
      type?: string;
      source?: 'GENERATED' | 'UPLOADED' | 'IMPORTED';
      search?: string;
      collectionId?: string;
      favorite?: boolean;
    },
  ) {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 24, 100);
    const where: Record<string, unknown> = { organizationId };
    if (params.type) where['type'] = params.type;
    if (params.source) {
      // Map source to provenance source
      const sourceMap: Record<string, string> = {
        GENERATED: 'ai',
        UPLOADED: 'upload',
        IMPORTED: 'import',
      };
      where.provenance = { source: sourceMap[params.source] };
    }
    if (params.collectionId) where['collectionId'] = params.collectionId;
    if (params.favorite) where['isFavorite'] = true;
    if (params.search) {
      where['OR'] = [
        { title: { contains: params.search, mode: 'insensitive' } },
        { prompt: { contains: params.search, mode: 'insensitive' } },
        {
          variants: {
            some: {
              fileName: { contains: params.search, mode: 'insensitive' },
            },
          },
        },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.mediaAsset.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          variants: { orderBy: { variantNumber: 'desc' } },
          provenance: true,
          collection: { select: { id: true, name: true } },
          _count: { select: { usage: true } },
        },
      }),
      this.prisma.mediaAsset.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async findOne(organizationId: string, id: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, organizationId },
      include: {
        variants: { orderBy: { variantNumber: 'desc' } },
        provenance: true,
        collection: true,
        usage: { include: { content: { select: { id: true, title: true } } } },
      },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy media');
    // Map thumbnailUrl cho variant đầu tiên nếu có thumbnailPath
    const v0 = asset.variants?.[0];
    if (v0?.thumbnailPath) {
      (v0 as { thumbnailUrl?: string }).thumbnailUrl = `/api/static/${v0.thumbnailPath}`;
    }
    return asset;
  }

  /** Thống kê media theo type và source (dùng groupBy, không load toàn bộ items). */
  async stats(organizationId: string) {
    const [byType, total, assets] = await Promise.all([
      this.prisma.mediaAsset.groupBy({
        by: ['type'],
        where: { organizationId },
        _count: { _all: true },
      }),
      this.prisma.mediaAsset.count({ where: { organizationId } }),
      this.prisma.mediaAsset.findMany({
        where: { organizationId },
        include: {
          provenance: true,
          variants: { take: 1, orderBy: { variantNumber: 'desc' } },
        },
      }),
    ]);

    const typeCounts: Record<string, number> = {};
    for (const t of byType) {
      typeCounts[t.type] = t._count._all;
    }

    const sourceCounts: Record<string, number> = {};
    for (const a of assets) {
      const prov = a.provenance?.source;
      if (prov) {
        const key =
          { ai: 'GENERATED', upload: 'UPLOADED', import: 'IMPORTED' }[prov] ??
          'OTHER';
        sourceCounts[key] = (sourceCounts[key] ?? 0) + 1;
      }
    }

    return {
      total,
      byType: typeCounts,
      bySource: sourceCounts,
    };
  }

  async update(
    organizationId: string,
    id: string,
    dto: {
      title?: string;
      isFavorite?: boolean;
      tags?: string[];
      collectionId?: string | null;
    },
  ) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, organizationId },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy media');
    const data: Record<string, unknown> = {};
    if (dto.title !== undefined) data['title'] = dto.title;
    if (dto.isFavorite !== undefined) data['isFavorite'] = dto.isFavorite;
    if (dto.tags !== undefined) data['tags'] = dto.tags;
    if (dto.collectionId !== undefined) data['collectionId'] = dto.collectionId;
    return this.prisma.mediaAsset.update({
      where: { id },
      data,
      include: { variants: true, collection: true },
    });
  }

  async upload(
    organizationId: string,
    file: {
      buffer: Buffer;
      originalname: string;
      mimetype: string;
      size: number;
    },
    collectionId?: string,
  ) {
    if (!file) throw new BadRequestException('Thiếu file upload');
    if (!file.buffer?.length) {
      throw new BadRequestException('File upload rỗng hoặc thiếu dữ liệu (buffer).');
    }

    // Validate file type and size (defense in depth)
    const mime = file.mimetype.toLowerCase();
    const isImage = ALLOWED_IMAGE_TYPES.includes(mime);
    const isVideo = ALLOWED_VIDEO_TYPES.includes(mime);

    if (!isImage && !isVideo) {
      throw new BadRequestException(
        `Loại file không được hỗ trợ: ${file.mimetype}. Chỉ chấp nhận hình ảnh (jpeg, png, webp, gif) và video (mp4, webm, quicktime).`,
      );
    }

    const maxSize = isImage ? MAX_IMAGE_SIZE : MAX_VIDEO_SIZE;
    if (file.size > maxSize) {
      throw new BadRequestException(
        `File quá lớn (${Math.round(file.size / 1024 / 1024)}MB). Tối đa ${Math.round(maxSize / 1024 / 1024)}MB.`,
      );
    }

    // Sanitize filename
    const sanitizedName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '').replace(/^\/+/, '');

    // Path traversal check
    if (file.originalname.includes('..') || file.originalname.startsWith('/')) {
      throw new BadRequestException('Tên file chứa ký tự đường dẫn không an toàn.');
    }

    // Check for executable extensions
    const lowerName = sanitizedName.toLowerCase();
    const dangerousExts = [
      '.exe', '.bat', '.cmd', '.com', '.ps1', '.sh', '.js', '.vbs', '.scr',
      '.php', '.asp', '.aspx', '.jsp', '.py', '.rb', '.pl',
    ];
    if (dangerousExts.some((ext) => lowerName.endsWith(ext))) {
      throw new BadRequestException(`Không cho phép upload file thực thi: ${file.originalname}`);
    }

    const type = mime.startsWith('image/')
      ? 'IMAGE'
      : mime.startsWith('video/')
        ? 'VIDEO'
        : mime.startsWith('audio/')
          ? 'AUDIO'
          : 'DOCUMENT';

    // Check if file already exists before creating asset
    const existingAsset = await this.prisma.mediaAsset.findFirst({
      where: {
        organizationId,
        title: file.originalname,
        OR: [
          { provenance: { source: 'upload' } },
          { }
        ]
      },
    });

    if (existingAsset) {
      // File already exists, update instead of create
      await this.prisma.mediaAsset.update({
        where: { id: existingAsset.id },
        data: {
          title: file.originalname,
          ...(type && { type: type as never }),
        },
      });
      await this.prisma.mediaProvenance.create({
        data: {
          assetId: existingAsset.id,
          source: 'upload',
          aiProvider: 'upload',
        },
      });
      return this.findOne(organizationId, existingAsset.id);
    }

    const asset = await this.prisma.mediaAsset.create({
      data: {
        organizationId,
        collectionId: collectionId || undefined,
        type: type as never,
        title: file.originalname,
      },
    });

    const folder =
      type === 'IMAGE'
        ? 'images'
        : type === 'VIDEO'
          ? 'videos'
          : type === 'AUDIO'
            ? 'audio'
            : 'content';
    const ext = sanitizedName.includes('.')
      ? sanitizedName.split('.').pop()!.toLowerCase()
      : 'bin';
    const storagePath = `${folder}/${new Date().getFullYear()}/${asset.id}-${crypto
      .randomBytes(4)
      .toString('hex')}.${ext}`;

    try {
    const saved = await this.storage.save(file.buffer, storagePath);

// Check if file exists and has content before setting status
    let fileSize = 0;
    try {
      const buf = await this.storage.read(storagePath);
      fileSize = buf.length;
    } catch {
      // File read failed
    }
    const status = fileSize > 0 ? 'GENERATED' : 'FAILED';

    // Generate thumbnail for image or video
    let thumbPath: string | null = null;
    let thumbWidth: number | null = null;
    let thumbHeight: number | null = null;

    if (type === 'IMAGE') {
      // Generate WebP thumbnail 480px wide for images
      const thumbFileName = `${asset.id}-thumb-${crypto.randomBytes(3).toString('hex')}.webp`;
      thumbPath = `thumbnails/${new Date().getFullYear()}/${thumbFileName}`;
      const thumbOutput = path.resolve(resolveStorageRoot(), thumbPath);
      const dims = await this.ffmpeg.getImageDimensions(saved.path);
      const targetWidth = 480;
      const targetHeight = Math.round((dims.height / dims.width) * targetWidth);
      try {
        await this.ffmpeg.transformImage(saved.path, thumbOutput, {
          width: targetWidth,
          height: targetHeight,
          format: 'webp',
          quality: 80,
        });
        thumbWidth = targetWidth;
        thumbHeight = targetHeight;
      } catch {
        // Thumbnail generation failed, continue without thumbnail
      }
    } else if (type === 'VIDEO') {
      // Generate poster frame thumbnail at 1s for videos
      const thumbFileName = `${asset.id}-thumb-${crypto.randomBytes(3).toString('hex')}.jpg`;
      thumbPath = `thumbnails/${new Date().getFullYear()}/${thumbFileName}`;
      const thumbOutput = path.resolve(resolveStorageRoot(), thumbPath);
      try {
        await this.ffmpeg.extractThumbnail(saved.path, thumbOutput, 1);
        const dims = await this.ffmpeg.getImageDimensions(thumbOutput);
        thumbWidth = dims.width;
        thumbHeight = dims.height;
      } catch {
        // Thumbnail generation failed, continue without thumbnail
      }
    }

    let width: number | null = null;
    let height: number | null = null;
    let duration: number | null = null;
    let fps: number | null = null;
    let codec: string | null = null;

    if (type === 'IMAGE') {
      const dims = await this.ffmpeg.getImageDimensions(saved.path);
      width = dims.width;
      height = dims.height;
    } else if (type === 'VIDEO') {
      try {
        const meta = await this.ffmpeg.getVideoMetadata(saved.path);
        width = meta.width;
        height = meta.height;
        duration = meta.duration;
        fps = meta.fps;
        codec = meta.codec;
      } catch {
        // Non-fatal metadata fallback
      }
    }

    const variant = await this.prisma.mediaVariant.create({
      data: {
        mediaAssetId: asset.id,
        variantNumber: 1,
        storagePath,
        thumbnailPath: thumbPath,
        fileName: sanitizedName,
        mimeType: file.mimetype,
        fileSize: file.size,
        width,
        height,
        duration,
        fps,
        codec,
        format: ext,
        aiProvider: 'upload',
        aiModel: 'upload',
      },
    });

    await this.prisma.mediaAsset.update({
      where: { id: asset.id },
      data: { currentVariantId: variant.id, status },
    });
    await this.prisma.mediaProvenance.create({
      data: {
        assetId: asset.id,
        source: 'upload',
        aiProvider: 'upload',
        aiModel: 'upload',
      },
    });

    return this.findOne(organizationId, asset.id);
    } catch (err) {
      // Không để asset kẹt GENERATING khi save/xử lý lỗi.
      await this.prisma.mediaAsset
        .update({ where: { id: asset.id }, data: { status: 'FAILED' } })
        .catch(() => undefined);
      throw err;
    }
  }

  async remove(organizationId: string, id: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, organizationId },
      include: { variants: true },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy media');
    for (const v of asset.variants) {
      await this.storage.delete(v.storagePath);
    }
    await this.prisma.mediaAsset.delete({ where: { id } });
    return { success: true };
  }

  /**
   * Kiểm tra tính toàn vẹn: đối chiếu DB với file vật lý để phân loại chính xác
   * thay vì gán tất cả là "FILE HỎNG".
   */
  async verifyIntegrity(organizationId: string) {
    const assets = await this.prisma.mediaAsset.findMany({
      where: { organizationId },
      include: { variants: { orderBy: { variantNumber: 'desc' } } },
    });

    const result = {
      total: assets.length,
      ok: 0,
      generating: 0,
      missingFile: 0,
      emptyFile: 0,
      noVariant: 0,
      failed: 0,
      items: [] as {
        id: string;
        type: string;
        status: string;
        kind: string;
        storagePath?: string;
        fileSize?: number;
      }[],
    };

    for (const a of assets) {
      const v = a.variants[0];
      let kind = 'ok';

      if (a.status === 'GENERATING') {
        kind = 'generating';
        result.generating++;
      } else if (!v) {
        kind = 'no-variant';
        result.noVariant++;
      } else if (!(await this.storage.exists(v.storagePath))) {
        kind = 'missing-file';
        result.missingFile++;
      } else {
        // File tồn tại: kiểm tra dung lượng thực > 0
        let size = 0;
        try {
          const buf = await this.storage.read(v.storagePath);
          size = buf.length;
        } catch {
          size = 0;
        }
        if (size === 0) {
          kind = 'empty-file';
          result.emptyFile++;
        } else {
          kind = 'ok';
          result.ok++;
        }
      }

      if (a.status === 'FAILED' && kind === 'ok') {
        kind = 'failed-but-file-exists';
        result.failed++;
      }

      if (kind !== 'ok') {
        result.items.push({
          id: a.id,
          type: a.type,
          status: a.status,
          kind,
          storagePath: v?.storagePath,
          fileSize: v?.fileSize,
        });
      }
    }

    return result;
  }

  async cleanupBroken(organizationId: string) {
    const assets = await this.prisma.mediaAsset.findMany({
      where: { organizationId },
      include: { variants: true },
    });
    let removed = 0;
    for (const a of assets) {
      const v = a.variants[0];
      const isLegacyMock =
        a.status === 'FAILED' ||
        v?.format === 'bmp' ||
        v?.aiProvider === 'mock' ||
        (v && !(await this.storage.exists(v.storagePath)));
      if (isLegacyMock) {
        for (const variant of a.variants) {
          await this.storage.delete(variant.storagePath);
        }
        await this.prisma.mediaAsset.delete({ where: { id: a.id } });
        removed++;
      }
    }
    return { removed };
  }

  async getCollections(organizationId: string) {
    const [byType, custom] = await Promise.all([
      this.prisma.mediaAsset.groupBy({
        by: ['type'],
        where: { organizationId },
        _count: { _all: true },
      }),
      this.prisma.mediaCollection.findMany({
        where: { organizationId },
        orderBy: { name: 'asc' },
        include: { _count: { select: { assets: true } } },
      }),
    ]);
    return [
      ...byType.map((t) => ({ name: t.type, count: t._count._all, kind: 'type' })),
      ...custom.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        count: c._count.assets,
        kind: 'custom',
      })),
    ];
  }

  async createCollection(
    organizationId: string,
    dto: { name: string; description?: string },
  ) {
    if (!dto.name?.trim()) {
      throw new BadRequestException('Tên collection không được để trống');
    }
    return this.prisma.mediaCollection.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
      },
    });
  }

  async deleteCollection(organizationId: string, id: string) {
    const col = await this.prisma.mediaCollection.findFirst({
      where: { id, organizationId },
    });
    if (!col) throw new NotFoundException('Không tìm thấy collection');
    await this.prisma.mediaCollection.delete({ where: { id } });
    return { success: true };
  }
}
