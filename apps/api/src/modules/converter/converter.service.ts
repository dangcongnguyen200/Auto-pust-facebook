import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { Queue } from 'bull';
import { InjectQueue } from '@nestjs/bull';
import { ExtractFramesDto } from './converter.dto';

@Injectable()
export class ConverterService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('video.toImage') private readonly extractQueue: Queue,
  ) {}

  async extract(organizationId: string, dto: ExtractFramesDto) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: dto.assetId, organizationId, type: 'VIDEO' },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy video');

    const format = dto.format ?? 'jpg';
    const job = await this.prisma.extractJob.create({
      data: {
        assetId: dto.assetId,
        method: (dto.method ?? 'INTERVAL') as never,
        config: {
          interval: dto.interval ?? 2,
          maxFrames: dto.maxFrames ?? 20,
          startTime: dto.startTime ?? 0,
          endTime: dto.endTime ?? null,
          format,
        } as object,
        status: 'PENDING',
      },
    });
    const queued = await this.extractQueue.add(
      'extract',
      {
        extractJobId: job.id,
        assetId: dto.assetId,
        organizationId,
        method: dto.method ?? 'INTERVAL',
        interval: dto.interval ?? 2,
        maxFrames: dto.maxFrames ?? 20,
        startTime: dto.startTime ?? 0,
        endTime: dto.endTime ?? null,
        format,
      },
      { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
    );
    return { job, jobId: String(queued.id) };
  }

  async getJob(organizationId: string, jobId: string) {
    const assetIds = await this.prisma.mediaAsset.findMany({
      where: { organizationId },
      select: { id: true },
    });
    const idSet = new Set(assetIds.map((a) => a.id));

    const job = await this.prisma.extractJob.findUnique({
      where: { id: jobId },
    });
    if (!job || !idSet.has(job.assetId)) {
      throw new NotFoundException('Không tìm thấy job');
    }
    const frames = await this.prisma.videoFrame.findMany({
      where: { jobId },
      orderBy: { frameNumber: 'asc' },
    });
    return { job, frames };
  }

  async selectFrame(
    organizationId: string,
    frameId: string,
    selected?: boolean,
  ) {
    const frame = await this.prisma.videoFrame.findUnique({
      where: { id: frameId },
    });
    if (!frame) throw new NotFoundException('Không tìm thấy frame');
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: frame.assetId, organizationId },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy frame');

    return this.prisma.videoFrame.update({
      where: { id: frameId },
      data: { selected: selected ?? !frame.selected },
    });
  }

  async saveFrames(organizationId: string, jobId: string) {
    const extractJob = await this.prisma.extractJob.findUnique({
      where: { id: jobId },
    });
    if (!extractJob) throw new NotFoundException('Không tìm thấy job');
    const video = await this.prisma.mediaAsset.findFirst({
      where: { id: extractJob.assetId, organizationId },
    });
    if (!video) throw new NotFoundException('Không tìm thấy video');

    const frames = await this.prisma.videoFrame.findMany({
      where: { jobId, selected: true },
      orderBy: { frameNumber: 'asc' },
    });
    if (frames.length === 0) {
      throw new BadRequestException('Chưa chọn frame nào');
    }

    const created: string[] = [];
    for (const frame of frames) {
      const ext = frame.storagePath.split('.').pop()?.toLowerCase() || 'jpg';
      const mimeType =
        ext === 'png'
          ? 'image/png'
          : ext === 'webp'
            ? 'image/webp'
            : 'image/jpeg';
      const asset = await this.prisma.mediaAsset.create({
        data: {
          organizationId,
          type: 'IMAGE',
          status: 'GENERATED',
          title: `Frame #${frame.frameNumber} (${frame.timestamp.toFixed(1)}s)`,
          prompt: `Frame từ video ${video.id} @ ${frame.timestamp.toFixed(1)}s`,
        },
      });
      const variant = await this.prisma.mediaVariant.create({
        data: {
          mediaAssetId: asset.id,
          variantNumber: 1,
          storagePath: frame.storagePath,
          fileName: `frame-${frame.frameNumber}.${ext}`,
          mimeType,
          fileSize: frame.fileSize,
          width: frame.width,
          height: frame.height,
          format: ext,
          aiProvider: 'ffmpeg-extract',
          aiModel: 'video-frame',
        },
      });
      await this.prisma.mediaAsset.update({
        where: { id: asset.id },
        data: { currentVariantId: variant.id },
      });
      await this.prisma.videoFrame.update({
        where: { id: frame.id },
        data: { convertedAssetId: asset.id },
      });
      created.push(asset.id);
    }
    return { savedCount: created.length, assetIds: created };
  }
}
