import { Controller, Get, Res } from '@nestjs/common';
import { Response } from 'express';
import { PrismaService } from './prisma.service';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import { resolveStorageRoot } from '@ama/shared';
import { resolveAiConfigFromEnv } from '@ama/ai-engine';
import * as fs from 'fs';

export interface HealthCheckResponse {
  status: string;
  timestamp: string;
  db: 'connected' | 'disconnected';
  redis: 'connected' | 'disconnected';
  queues?: Record<
    string,
    { waiting: number; active: number; delayed: number; failed: number }
  >;
}

@Controller()
export class AppController {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('content.generate') private readonly contentQueue: Queue,
    @InjectQueue('image.generate') private readonly imageQueue: Queue,
    @InjectQueue('video.generate') private readonly videoQueue: Queue,
    @InjectQueue('video.fromImages') private readonly fromImagesQueue: Queue,
    @InjectQueue('video.toImage') private readonly toImageQueue: Queue,
    @InjectQueue('publishing.publish') private readonly publishQueue: Queue,
    @InjectQueue('quality.check') private readonly qualityQueue: Queue,
  ) {}

  @Get('health/live')
  async liveCheck(@Res() res): Promise<void> {
    res.json({ status: 'healthy' });
  }

  @Get('health/ready')
  async readyCheck(@Res() res): Promise<void> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'not-ready', db: 'disconnected' });
    }
  }

  @Get('health')
  async health(): Promise<HealthCheckResponse> {
    let dbOk = false;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }

    const queues: Record<string, Queue> = {
      'content.generate': this.contentQueue,
      'image.generate': this.imageQueue,
      'video.generate': this.videoQueue,
      'video.fromImages': this.fromImagesQueue,
      'video.toImage': this.toImageQueue,
      'publishing.publish': this.publishQueue,
      'quality.check': this.qualityQueue,
    };

    let redisOk = false;
    const queueStats: NonNullable<HealthCheckResponse['queues']> = {};
    for (const [name, queue] of Object.entries(queues)) {
      try {
        const counts = await queue.getJobCounts();
        queueStats[name] = {
          waiting: counts['waiting'] ?? 0,
          active: counts['active'] ?? 0,
          delayed: counts['delayed'] ?? 0,
          failed: counts['failed'] ?? 0,
        };
        redisOk = true;
      } catch {
        // queue không truy cập được → Redis coi như down
      }
    }

    return {
      status: dbOk && redisOk ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      db: dbOk ? 'connected' : 'disconnected',
      redis: redisOk ? 'connected' : 'disconnected',
      queues: queueStats,
    };
  }

  @Get('health/system')
  async systemHealth() {
    const ffmpegPath = process.env['FFMPEG_PATH'] || 'ffmpeg';
    const ffprobePath = process.env['FFPROBE_PATH'] || 'ffprobe';
    const ffmpegExists = fs.existsSync(ffmpegPath);
    const ffprobeExists = fs.existsSync(ffprobePath);

    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: Math.round(process.uptime()),
      storageRoot: resolveStorageRoot(),
      storageWritable: (() => {
        try {
          const root = resolveStorageRoot();
          fs.mkdirSync(root, { recursive: true });
          fs.accessSync(root, fs.constants.W_OK);
          return true;
        } catch {
          return false;
        }
      })(),
      ai: (() => {
        try {
          const cfg = resolveAiConfigFromEnv();
          return { provider: cfg.provider, model: cfg.model };
        } catch {
          return { provider: 'unknown', model: 'unknown' };
        }
      })(),
      ffmpeg: {
        path: ffmpegPath,
        exists: ffmpegExists,
        probeExists: ffprobeExists,
      },
    };
  }
}