import './env';
import { Worker, Queue } from 'bullmq';
import IORedis, { type RedisOptions } from 'ioredis';
import {
  createAiProvider,
  resolveAiConfigFromEnv,
  AiProviderRequestError,
} from '@ama/ai-engine';
import {
  cleanTextForFacebook,
  randomDelay,
  pickProxy,
  decryptSecret,
  resolveStorageRoot,
  pickAutoTopic,
} from '@ama/shared';
import { PrismaClient, ContentStatus, MediaStatus } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import {
  generateImageWithFallback,
  addWatermark,
  runFfmpeg,
  probeVideo,
} from './pollinations';

function buildRedisOptions(): RedisOptions & { maxRetriesPerRequest: null } {
  const db = process.env['REDIS_DB'] ? Number(process.env['REDIS_DB']) : undefined;

  const common = {
    maxRetriesPerRequest: null as null,
    enableReadyCheck: true,
    retryStrategy: (times: number) => Math.min(times * 200, 5000),
    reconnectOnError: () => true,
    ...(db !== undefined && Number.isFinite(db) ? { db } : {}),
  };

  const url = process.env['REDIS_URL'];
  if (url) {
    // REDIS_URL có dạng redis://[:password@]host:port[/db]
    return { ...common };
  }

  return {
    host: process.env['REDIS_HOST'] ?? '127.0.0.1',
    port: Number(process.env['REDIS_PORT'] ?? 6379),
    password: process.env['REDIS_PASSWORD'] || undefined,
    ...common,
  };
}

const redisConnection = buildRedisOptions();

function createRedisClient(): IORedis {
  const url = process.env['REDIS_URL'];
  return url ? new IORedis(url, redisConnection) : new IORedis(redisConnection);
}

function describeRedisTarget(): string {
  const url = process.env['REDIS_URL'];
  if (url) return url.replace(/\/\/.*@/, '//***@');
  return `${process.env['REDIS_HOST'] ?? '127.0.0.1'}:${process.env['REDIS_PORT'] ?? 6379}`;
}

const STORAGE_ROOT = resolveStorageRoot();
fs.mkdirSync(STORAGE_ROOT, { recursive: true });

function relStorage(p: string): string {
  return path.relative(STORAGE_ROOT, p).replace(/\\/g, '/');
}

(async () => {
  try {
    const redis = createRedisClient();
    redis.on('error', () => undefined);
    await redis.ping();
    console.log(`✅ Redis connection ping successful (STORAGE_ROOT=${STORAGE_ROOT})`);
    await redis.quit();
  } catch (err) {
    const error = err as Error;
    console.error(
      '[worker] Không kết nối được Redis tại',
      describeRedisTarget(),
      `→ ${error.message}`,
    );
    process.exit(1);
  }
})().catch((err) => {
  console.error('[worker] Redis health check failed unexpectedly:', err);
  process.exit(1);
});

const connection = createRedisClient();
connection.on('error', (err) => {
  console.error('[worker] Redis error:', err.message);
});

// Don't leak secret in logs
const redisAuthInfo = process.env['REDIS_URL']
  ? process.env['REDIS_URL'].replace(/:[^@]*@/, ':****@')
  : `${process.env['REDIS_HOST'] ?? '127.0.0.1'}:${process.env['REDIS_PORT'] ?? 6379}`;

console.log('[worker] ✅ Worker starting...');
console.log(`[worker] 📦 Queues: content.generate, image.generate, video.generate, video.fromImages, video.toImage, publishing.publish, quality.check, creative.pipeline`);
console.log(`[worker] 🔴 Redis: ${redisAuthInfo}`);
console.log(`[worker] 💾 Storage root: ${STORAGE_ROOT}`);

process.on('unhandledRejection', (reason: any) => {
  console.error('[worker] ❌ Unhandled rejection at:', reason?.stack || reason);
});
const prisma = new PrismaClient();
const qualityQueue = new Queue('quality.check', { connection });
qualityQueue.on('error', (err) => {
  console.error('[worker] qualityQueue error:', err.message);
});

// Worker heartbeat in Redis for System Monitoring
async function writeHeartbeat() {
  try {
    await connection.set(
      'ama:worker:heartbeat',
      JSON.stringify({
        pid: process.pid,
        timestamp: new Date().toISOString(),
        storageRoot: STORAGE_ROOT,
      }),
      'EX',
      45,
    );
  } catch {
    // ignore transient heartbeat failure
  }
}
void writeHeartbeat();
setInterval(writeHeartbeat, 15_000).unref();

async function createNotification(params: {
  organizationId: string;
  type: string;
  title: string;
  message: string;
  resourceType?: string;
  resourceId?: string;
}) {
  try {
    await prisma.notification.create({
      data: {
        organizationId: params.organizationId,
        type: params.type,
        title: params.title,
        message: params.message,
        resourceType: params.resourceType ?? null,
        resourceId: params.resourceId ?? null,
      },
    });
  } catch {
    // non-fatal
  }
}

async function resolveWorkerAiProvider(
  organizationId?: string,
  preferredProvider?: string,
  preferredModel?: string,
) {
  await prisma.apiKeyPool.updateMany({
    where: { status: 'COOLDOWN', cooldownUntil: { lt: new Date() } },
    data: { status: 'ACTIVE', cooldownUntil: null },
  });

  const now = new Date();
  const key = await prisma.apiKeyPool.findFirst({
    where: {
      status: 'ACTIVE',
      OR: [{ cooldownUntil: null }, { cooldownUntil: { lt: now } }],
      ...(preferredProvider ? { provider: preferredProvider.toLowerCase() } : {}),
      ...(organizationId
        ? { AND: [{ OR: [{ organizationId }, { organizationId: null }] }] }
        : {}),
    },
    orderBy: [{ priority: 'desc' }, { usageCount: 'asc' }, { lastUsedAt: 'asc' }],
  });

  if (key) {
    await prisma.apiKeyPool.update({
      where: { id: key.id },
      data: { usageCount: { increment: 1 }, lastUsedAt: new Date() },
    });
    return {
      poolKeyId: key.id,
      provider: createAiProvider({
        provider: key.provider,
        apiKey: decryptSecret(key.keyValue),
        model: preferredModel ?? key.model ?? undefined,
        baseUrl: key.baseUrl ?? undefined,
      }),
    };
  }

  const envCfg = resolveAiConfigFromEnv();
  return {
    poolKeyId: null as string | null,
    provider: createAiProvider({
      provider: preferredProvider ?? envCfg.provider,
      apiKey: envCfg.apiKey,
      model: preferredModel ?? envCfg.model,
      baseUrl: envCfg.baseUrl,
    }),
  };
}

async function buildBrandPrompt(
  organizationId?: string,
  brandId?: string,
): Promise<string | undefined> {
  if (!brandId || !organizationId) return undefined;
  const brand = await prisma.brand.findFirst({
    where: { id: brandId, organizationId },
  });
  if (!brand) return undefined;
  const voice = (brand.voiceConfig ?? {}) as Record<string, unknown>;
  return [
    `Bạn là chuyên gia marketing cho thương hiệu "${brand.name}".`,
    brand.description ? `Mô tả: ${brand.description}` : '',
    brand.targetAudience ? `Khách hàng mục tiêu: ${brand.targetAudience}` : '',
    voice['tone'] ? `Giọng văn: ${voice['tone']}` : '',
    brand.hashtagRules ? `Hashtag: ${brand.hashtagRules}` : '',
    brand.ctaRules ? `CTA: ${brand.ctaRules}` : '',
    brand.guidelines ? `Lưu ý nội dung: ${brand.guidelines}` : '',
  ]
    .filter(Boolean)
    .join('\n') || undefined;
}

// ============================================================
// Worker 1: Queue 'default'
// ============================================================
const defaultWorker = new Worker(
  'default',
  async (job) => {
    console.log(`📦 Processing default job: id=${job.id}, name=${job.name}`);
  },
  { connection },
);
defaultWorker.on('error', (err) => console.error('❌ Default worker error:', err));

// ============================================================
// Worker 2: Queue 'content.generate'
// ============================================================
const contentGenerateWorker = new Worker(
  'content.generate',
  async (job) => {
    const {
      contentId,
      organizationId,
      brandId,
      prompt,
      variantsCount,
      temperature,
      provider: preferredProvider,
      model,
    } = job.data as {
      contentId: string;
      organizationId?: string;
      brandId?: string;
      prompt: string;
      variantsCount: number;
      temperature: number;
      provider?: string;
      model?: string;
    };

    console.log(`📦 Processing content.generate job id=${job.id}, contentId=${contentId}`);
    const contentRecord = await prisma.content.findUnique({ where: { id: contentId } });
    const orgId = organizationId ?? contentRecord?.organizationId;
    const effectiveBrandId = brandId ?? contentRecord?.brandId ?? undefined;

    try {
      await prisma.content.update({
        where: { id: contentId },
        data: { status: ContentStatus.GENERATING, updatedAt: new Date() },
      });

      const systemPrompt = await buildBrandPrompt(orgId, effectiveBrandId);
      const { poolKeyId, provider } = await resolveWorkerAiProvider(
        orgId,
        preferredProvider,
        model,
      );

      const lastVersion = await prisma.contentVersion.findFirst({
        where: { contentId },
        orderBy: { versionNumber: 'desc' },
        select: { versionNumber: true },
      });
      const versionNumber = (lastVersion?.versionNumber ?? 0) + 1;

      const firstResult = await provider.generateText({
        prompt,
        systemPrompt,
        temperature,
        model,
        maxTokens: 2000,
      }).catch(async (err) => {
        if (poolKeyId && err instanceof AiProviderRequestError && err.status === 429) {
          await prisma.apiKeyPool.update({
            where: { id: poolKeyId },
            data: {
              status: 'COOLDOWN',
              cooldownUntil: new Date(Date.now() + 60_000),
              lastError: err.message,
              errorCount: { increment: 1 },
            },
          });
        }
        throw err;
      });

      const version = await prisma.contentVersion.create({
        data: {
          contentId,
          versionNumber,
          body: firstResult.text,
          aiProvider: firstResult.provider,
          aiModel: firstResult.model,
          tokensUsed: Math.round(firstResult.tokensUsed),
        },
      });

      if (orgId) {
        await prisma.aiUsageLog.create({
          data: {
            organizationId: orgId,
            provider: firstResult.provider,
            model: firstResult.model,
            operation: 'worker_content_generate',
            tokensUsed: Math.round(firstResult.tokensUsed),
            latencyMs: firstResult.latencyMs ?? null,
            status: 'SUCCESS',
          },
        });
      }

      await prisma.content.update({
        where: { id: contentId },
        data: {
          status: ContentStatus.GENERATED,
          currentVersionId: version.id,
          updatedAt: new Date(),
        },
      });

      const strategies = ['AIDA', 'PAS', 'Storytelling'];
      for (let i = 2; i <= variantsCount; i++) {
        const strategy = strategies[(i - 2) % strategies.length];
        const variantResult = await provider.generateText({
          prompt: `Hãy viết biến thể theo khung ${strategy} (khác biệt về mở đầu và cách diễn đạt):\n${prompt}`,
          systemPrompt,
          temperature,
          model,
          maxTokens: 2000,
        });
        const lastVariant = await prisma.contentVariant.findFirst({
          where: { contentId },
          orderBy: { variantNumber: 'desc' },
          select: { variantNumber: true },
        });
        await prisma.contentVariant.create({
          data: {
            contentId,
            variantNumber: (lastVariant?.variantNumber ?? 0) + 1,
            body: variantResult.text,
            strategy,
          },
        });
      }

      if (orgId) {
        const check = await prisma.qualityCheck.create({
          data: { organizationId: orgId, contentId, status: 'PENDING' },
        });
        await qualityQueue.add('check', { checkId: check.id });
        await createNotification({
          organizationId: orgId,
          type: 'CONTENT_GENERATED',
          title: 'Đã tạo nội dung AI',
          message: `Bài viết "${contentRecord?.title ?? contentId}" đã tạo xong (${firstResult.provider}/${firstResult.model}).`,
          resourceType: 'content',
          resourceId: contentId,
        });
      }
      console.log(`✅ Content ${contentId} done via ${firstResult.provider}`);
    } catch (error) {
      console.error(`❌ Generate job failed for content ${contentId}:`, error);
      await prisma.content.update({
        where: { id: contentId },
        data: { status: ContentStatus.FAILED, updatedAt: new Date() },
      });
      if (orgId) {
        await createNotification({
          organizationId: orgId,
          type: 'JOB_FAILED',
          title: 'Tạo nội dung thất bại',
          message: `Bài viết "${contentRecord?.title ?? contentId}" lỗi: ${error instanceof Error ? error.message : String(error)}`,
          resourceType: 'content',
          resourceId: contentId,
        });
      }
      throw error;
    }
  },
  { connection },
);
contentGenerateWorker.on('error', (err) =>
  console.error('❌ Content generate worker error:', err),
);

// ============================================================
// Worker 3: Queue 'image.generate'
// ============================================================
const imageGenerateWorker = new Worker(
  'image.generate',
  async (job) => {
    const {
      mediaAssetId,
      organizationId,
      prompt,
      variantsCount,
      width,
      height,
    } = job.data as {
      mediaAssetId: string;
      organizationId?: string;
      prompt: string;
      variantsCount?: number;
      width?: number;
      height?: number;
    };
    console.log(`🖼️ Processing image.generate job id=${job.id}, mediaAssetId=${mediaAssetId}`);

    const imgW = width ?? Number(process.env['IMAGE_FREE_WIDTH'] ?? 1024);
    const imgH = height ?? Number(process.env['IMAGE_FREE_HEIGHT'] ?? 1024);

    try {
      await prisma.mediaAsset.update({
        where: { id: mediaAssetId },
        data: { status: MediaStatus.GENERATING, updatedAt: new Date() },
      });

      const count = Math.min(variantsCount ?? 2, 4);
      const baseSeed = crypto.randomInt(1, 1_000_000);
      let lastImageProvider: { provider: string; model: string; isMock: boolean; fallbackReason?: string } | null = null;
      for (let i = 1; i <= count; i++) {
        const dir = path.join(STORAGE_ROOT, 'images', mediaAssetId);
        fs.mkdirSync(dir, { recursive: true });
        const fileName = `variant-${i}-${crypto.randomBytes(3).toString('hex')}.jpg`;
        const filePath = path.join(dir, fileName);

        const generated = await generateImageWithFallback(
          prompt,
          imgW,
          imgH,
          baseSeed + i * 1000,
          process.env['IMAGE_FREE_MODEL'] ?? 'flux',
        );
        fs.writeFileSync(filePath, generated.buf);
        lastImageProvider = generated;

        try {
          await addWatermark(filePath, 'AMA');
        } catch (wmErr) {
          console.warn(`   Watermark failed (continue): ${wmErr}`);
        }

        const stat = fs.statSync(filePath);
        const lastVariant = await prisma.mediaVariant.findFirst({
          where: { mediaAssetId },
          orderBy: { variantNumber: 'desc' },
          select: { variantNumber: true },
        });
        await prisma.mediaVariant.create({
          data: {
            mediaAssetId,
            variantNumber: (lastVariant?.variantNumber ?? 0) + 1,
            storagePath: relStorage(filePath),
            fileName,
            mimeType: 'image/jpeg',
            fileSize: stat.size,
            width: imgW,
            height: imgH,
            format: 'jpg',
            aiProvider: lastImageProvider?.provider ?? 'pollinations',
            aiModel: lastImageProvider?.model ?? (process.env['IMAGE_FREE_MODEL'] ?? 'flux'),
            metadata: lastImageProvider?.isMock
              ? { isMock: true, fallbackReason: lastImageProvider.fallbackReason ?? null }
              : undefined,
          },
        });
      }

      await prisma.mediaProvenance.upsert({
        where: { assetId: mediaAssetId },
        create: {
          assetId: mediaAssetId,
          source: lastImageProvider?.isMock ? 'mock' : 'ai',
          prompt,
          aiProvider: lastImageProvider?.provider ?? 'pollinations',
          aiModel: lastImageProvider?.model ?? (process.env['IMAGE_FREE_MODEL'] ?? 'flux'),
        },
        update: { prompt },
      });

      const firstVariant = await prisma.mediaVariant.findFirst({
        where: { mediaAssetId },
        orderBy: { variantNumber: 'asc' },
      });
      await prisma.mediaAsset.update({
        where: { id: mediaAssetId },
        data: {
          status: MediaStatus.GENERATED,
          currentVariantId: firstVariant?.id,
          updatedAt: new Date(),
        },
      });
      if (organizationId) {
        await createNotification({
          organizationId,
          type: 'IMAGE_GENERATED',
          title: 'Đã tạo ảnh AI',
          message: `Đã tạo xong ${count} biến thể ảnh (${imgW}x${imgH})${lastImageProvider?.isMock ? ' — ảnh MOCK placeholder vì provider ảnh không dùng được' : ''}.`,
          resourceType: 'media',
          resourceId: mediaAssetId,
        });
      }
      console.log(`✅ MediaAsset ${mediaAssetId}: GENERATED (${count} variants)`);
    } catch (error) {
      console.error(`❌ Image generate job failed for asset ${mediaAssetId}:`, error);
      await prisma.mediaAsset.update({
        where: { id: mediaAssetId },
        data: { status: MediaStatus.FAILED, updatedAt: new Date() },
      });
      if (organizationId) {
        await createNotification({
          organizationId,
          type: 'JOB_FAILED',
          title: 'Tạo ảnh thất bại',
          message: `Tạo ảnh thất bại: ${error instanceof Error ? error.message : String(error)}`,
          resourceType: 'media',
          resourceId: mediaAssetId,
        });
      }
      throw error;
    }
  },
  { connection, concurrency: 2 },
);
imageGenerateWorker.on('error', (err) =>
  console.error('❌ Image generate worker error:', err),
);

// ============================================================
// Helper: motion filter (Ken Burns) cho từng ảnh
// ============================================================
function buildMotionFilter(
  motion: string,
  frames: number,
  w: number,
  h: number,
  fps: number,
): string {
  const d = Math.max(1, frames);
  const center = `x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
  const common = `d=${d}:s=${w}x${h}:fps=${fps}`;
  switch (motion) {
    case 'zoom_out':
      return `zoompan=z='max(1.15-0.15*on/${d},1.0)':${center}:${common}`;
    case 'pan_left':
      return `zoompan=z='1.12':x='(iw-iw/zoom)*(1-on/${d})':y='ih/2-(ih/zoom/2)':${common}`;
    case 'pan_right':
      return `zoompan=z='1.12':x='(iw-iw/zoom)*(on/${d})':y='ih/2-(ih/zoom/2)':${common}`;
    case 'pan_up':
      return `zoompan=z='1.12':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*(1-on/${d})':${common}`;
    case 'pan_down':
      return `zoompan=z='1.12':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*(on/${d})':${common}`;
    case 'static':
      return `zoompan=z='1.0':x='0':y='0':${common}`;
    case 'zoom_in':
    default:
      return `zoompan=z='min(1.0+0.15*on/${d},1.15)':${center}:${common}`;
  }
}

/** Escape text cho filter drawtext của FFmpeg. */
function escapeDrawText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/:/g, '\\:')
    .replace(/%/g, '\\%');
}

function resolveFontPath(): string | undefined {
  const candidates = [
    process.env['WATERMARK_FONT'],
    'C:/Windows/Fonts/arial.ttf',
    'C:/Windows/Fonts/segoeui.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  ].filter(Boolean) as string[];
  return candidates.find((f) => {
    try {
      return fs.existsSync(f);
    } catch {
      return false;
    }
  });
}

// ============================================================
// Helper: Render Ken Burns video from image list
// ============================================================
async function renderSlideshowFromImages(params: {
  dir: string;
  images: {
    path: string;
    duration: number;
    motion?: string;
    textOverlay?: string;
  }[];
  width: number;
  height: number;
  fps: number;
  motion: string;
  transition?: string;
  transitionDuration?: number;
  subtitle?: string;
  textPosition?: string;
  textColor?: string;
  textSize?: number;
  onProgress?: (pct: number, stage: string) => Promise<void> | void;
}): Promise<{ filePath: string; thumbPath: string; totalDuration: number }> {
  if (params.images.length === 0) {
    throw new Error('Danh sách ảnh rỗng — không thể render video');
  }

  const workDir = params.dir;
  fs.mkdirSync(workDir, { recursive: true });
  const framesDir = path.join(workDir, `scene-frames-${crypto.randomBytes(4).toString('hex')}`);
  fs.mkdirSync(framesDir, { recursive: true });

  try {
    const transition = params.transition ?? 'none';
    const td =
      transition === 'none'
        ? 0
        : Math.min(Math.max(params.transitionDuration ?? 0.6, 0.2), 2);
    const fontPath = resolveFontPath();
    const clips: string[] = [];
    let rawDuration = 0;

    // ---------- Bước 1: render từng scene ----------
    for (let i = 0; i < params.images.length; i++) {
      const item = params.images[i];
      if (!fs.existsSync(item.path)) {
        throw new Error(`Không tìm thấy file ảnh: ${item.path}`);
      }
      if (!item.duration || item.duration <= 0) {
        throw new Error(`Thời lượng không hợp lệ cho ảnh #${i + 1}`);
      }

      const clipPath = path.join(framesDir, `clip-${i + 1}.mp4`);
      const totalFrames = Math.max(1, Math.round(item.duration * params.fps));
      const motion = item.motion ?? params.motion;
      const motionFilter = buildMotionFilter(
        motion,
        totalFrames,
        params.width,
        params.height,
        params.fps,
      );

      const filters = [
        `scale=${params.width * 2}:${params.height * 2}:force_original_aspect_ratio=increase`,
        `crop=${params.width * 2}:${params.height * 2}`,
        motionFilter,
        'setsar=1',
      ];

      if (item.textOverlay && fontPath) {
        const y =
          item.textOverlay.length > 0 && params.textPosition === 'top'
            ? 'h/12'
            : params.textPosition === 'center'
              ? '(h-th)/2'
              : 'h-th-h/12';
        filters.push(
          `drawtext=fontfile='${fontPath.replace(/\\/g, '/').replace(/:/g, '\\:')}'` +
            `:text='${escapeDrawText(item.textOverlay)}'` +
            `:fontcolor=${params.textColor ?? 'white'}` +
            `:fontsize=${params.textSize ?? Math.round(params.height / 14)}` +
            `:box=1:boxcolor=black@0.5:boxborderw=14` +
            `:x=(w-text_w)/2:y=${y}`,
        );
      }

      await runFfmpeg([
        '-y',
        '-loop',
        '1',
        '-i',
        item.path,
        '-t',
        String(item.duration),
        '-vf',
        filters.join(','),
        '-r',
        String(params.fps),
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'veryfast',
        '-threads',
        '2',
        clipPath,
      ]);
      clips.push(clipPath);
      rawDuration += item.duration;

      if (params.onProgress) {
        const pct = Math.round(((i + 1) / params.images.length) * 60);
        await params.onProgress(pct, `Đang tạo chuyển động (${i + 1}/${params.images.length})`);
      }
    }

    const filePath = path.join(workDir, 'video.mp4');
    const expectedDuration = Math.max(0.5, rawDuration - td * (clips.length - 1));

    // ---------- Bước 2: ghép scene (+ transition) ----------
    if (clips.length === 1) {
      fs.copyFileSync(clips[0], filePath);
    } else if (transition === 'none') {
      const concatList = path.join(framesDir, 'concat.txt');
      fs.writeFileSync(
        concatList,
        clips.map((c) => `file '${c.replace(/\\/g, '/')}'`).join('\n'),
      );
      await runFfmpeg([
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        concatList,
        '-c',
        'copy',
        filePath,
      ]);
    } else {
      // xfade nối tuần tự; offset = tổng thời lượng tới thời điểm chuyển - td
      const inputs: string[] = [];
      for (const c of clips) inputs.push('-i', c);

      let filter = '';
      let accDuration = params.images[0].duration;
      let lastLabel = '0:v';
      for (let i = 1; i < clips.length; i++) {
        const offset = Math.max(0, accDuration - td);
        const outLabel = i === clips.length - 1 ? 'vout' : `v${i}`;
        filter +=
          `[${lastLabel}][${i}:v]xfade=transition=${transition === 'crossfade' ? 'fade' : transition}` +
          `:duration=${td}:offset=${offset.toFixed(3)}[${outLabel}];`;
        accDuration = accDuration + params.images[i].duration - td;
        lastLabel = outLabel;
      }

      await runFfmpeg([
        '-y',
        ...inputs,
        '-filter_complex',
        filter.replace(/;$/, ''),
        '-map',
        '[vout]',
        '-r',
        String(params.fps),
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'veryfast',
        '-threads',
        '2',
        filePath,
      ]);
    }

    if (params.onProgress) {
      await params.onProgress(80, 'Đang ghép scenes và áp dụng chuyển cảnh');
    }

    // ---------- Bước 3: phụ đề nếu có ----------
    if (params.subtitle && fontPath) {
      const subPath = path.join(workDir, 'video-sub.mp4');
      await runFfmpeg([
        '-y',
        '-i',
        filePath,
        '-vf',
        `drawtext=fontfile='${fontPath.replace(/\\/g, '/').replace(/:/g, '\\:')}'` +
          `:text='${escapeDrawText(params.subtitle)}'` +
          `:fontcolor=${params.textColor ?? 'white'}:fontsize=${Math.round(params.height / 22)}` +
          `:box=1:boxcolor=black@0.45:boxborderw=10` +
          `:x=(w-text_w)/2:y=h-th-h/16`,
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'veryfast',
        '-threads',
        '2',
        subPath,
      ]);
      fs.rmSync(filePath, { force: true });
      fs.renameSync(subPath, filePath);
    }

    // ---------- Bước 4: xác thực bằng FFprobe ----------
    if (!fs.existsSync(filePath)) {
      throw new Error('Render thất bại: file video không được tạo');
    }
    const stat = fs.statSync(filePath);
    if (stat.size < 1024) {
      throw new Error(`Render thất bại: file video quá nhỏ (${stat.size} bytes)`);
    }
    const probed = await probeVideo(filePath);
    if (!(probed.duration > 0)) {
      throw new Error('Render thất bại: không đọc được thời lượng video (FFprobe)');
    }

    const thumbPath = path.join(workDir, 'thumb.jpg');
    await runFfmpeg(['-y', '-ss', '0.5', '-i', filePath, '-frames:v', '1', '-update', '1', '-q:v', '2', thumbPath]);

    if (params.onProgress) {
      await params.onProgress(90, 'Đã verify video, đang lưu Media Library');
    }

    return {
      filePath,
      thumbPath,
      totalDuration: Number(probed.duration.toFixed(2)) || expectedDuration,
    };
  } finally {
    fs.rmSync(framesDir, { recursive: true, force: true });
  }
}

// ============================================================
// Worker 4: Queue 'video.generate'
// ============================================================
const videoGenerateWorker = new Worker(
  'video.generate',
  async (job) => {
    const {
      assetId,
      organizationId,
      prompt,
      duration,
      width,
      height,
      fps,
      scenes,
    } = job.data as {
      assetId: string;
      organizationId?: string;
      prompt: string;
      width?: number;
      height?: number;
      duration?: number;
      fps?: number;
      scenes?: { prompt?: string; description?: string; duration?: number; textOverlay?: string }[];
    };
    console.log(`🎬 Processing video.generate job id=${job.id}, assetId=${assetId}`);

    try {
      await prisma.mediaAsset.update({
        where: { id: assetId },
        data: { status: MediaStatus.GENERATING, updatedAt: new Date() },
      });

      const w = width ?? 1280;
      const h = height ?? 720;
      const targetFps = fps ?? 24;
      const dir = path.resolve(path.join(STORAGE_ROOT, 'videos', assetId));
      const framesDir = path.join(dir, 'scene-frames');
      fs.mkdirSync(framesDir, { recursive: true });

      const sceneSpecs =
        scenes && scenes.length > 0
          ? scenes
          : (() => {
              const videoDuration = Math.min(duration ?? 10, 170);
              const count = Math.max(1, Math.ceil(videoDuration / 5));
              const per = Number((videoDuration / count).toFixed(2));
              return Array.from({ length: count }).map((_, i) => ({
                prompt: `${prompt}, cinematic scene ${i + 1} of ${count}`,
                description: `Scene ${i + 1}: ${prompt.slice(0, 80)}`,
                duration: per,
              }));
            })();

      const sceneInputs: { path: string; duration: number; textOverlay?: string }[] = [];
      const baseSeed = crypto.randomInt(1, 1_000_000);
      const videoMock = (process.env['VIDEO_PROVIDER'] ?? '').toLowerCase() === 'mock';
      let sceneProvider = 'pollinations+ffmpeg';
      let sceneModel = process.env['IMAGE_FREE_MODEL'] ?? 'flux';
      for (let i = 0; i < sceneSpecs.length; i++) {
        const s = sceneSpecs[i];
        const imgPath = path.join(framesDir, `scene-${i + 1}.jpg`);
        const prevImageProvider = process.env['IMAGE_PROVIDER'];
        if (videoMock) process.env['IMAGE_PROVIDER'] = 'mock';
        try {
          const generated = await generateImageWithFallback(
            s.prompt || prompt,
            w,
            h,
            baseSeed + i * 7777,
            process.env['IMAGE_FREE_MODEL'] ?? 'flux',
          );
          fs.writeFileSync(imgPath, generated.buf);
          if (generated.isMock) {
            sceneProvider = 'mock-ffmpeg';
            sceneModel = 'placeholder-gradient';
          }
        } finally {
          if (videoMock) {
            if (prevImageProvider === undefined) delete process.env['IMAGE_PROVIDER'];
            else process.env['IMAGE_PROVIDER'] = prevImageProvider;
          }
        }
        sceneInputs.push({
          path: imgPath,
          duration: s.duration ?? 5,
          textOverlay: 'textOverlay' in s ? s.textOverlay : undefined,
        });
      }

      const rendered = await renderSlideshowFromImages({
        dir,
        images: sceneInputs,
        width: w,
        height: h,
        fps: targetFps,
        motion: 'zoom_in',
      });
      const stat = fs.statSync(rendered.filePath);

      const lastVariant = await prisma.mediaVariant.findFirst({
        where: { mediaAssetId: assetId },
        orderBy: { variantNumber: 'desc' },
        select: { variantNumber: true },
      });
      const variant = await prisma.mediaVariant.create({
        data: {
          mediaAssetId: assetId,
          variantNumber: (lastVariant?.variantNumber ?? 0) + 1,
          storagePath: relStorage(rendered.filePath),
          thumbnailPath: relStorage(rendered.thumbPath),
          fileName: 'video.mp4',
          mimeType: 'video/mp4',
          fileSize: stat.size,
          width: w,
          height: h,
          format: 'mp4',
          duration: rendered.totalDuration,
          fps: targetFps,
          codec: 'h264',
          bitrate: Math.round((stat.size * 8) / Math.max(1, rendered.totalDuration)),
          aiProvider: sceneProvider,
          aiModel: sceneModel,
        },
      });

      await prisma.mediaProvenance.upsert({
        where: { assetId },
        create: {
          assetId,
          source: sceneProvider === 'mock-ffmpeg' ? 'mock' : 'ai+ffmpeg',
          prompt,
          aiProvider: sceneProvider,
          aiModel: sceneModel,
        },
        update: { prompt },
      });

      await prisma.videoScene.deleteMany({ where: { mediaAssetId: assetId } });
      let cursor = 0;
      for (let i = 0; i < sceneSpecs.length; i++) {
        const dur = sceneSpecs[i].duration ?? 5;
        await prisma.videoScene.create({
          data: {
            mediaAssetId: assetId,
            sceneNumber: i + 1,
            startTime: cursor,
            endTime: cursor + dur,
            duration: dur,
            description: sceneSpecs[i].description ?? `Scene ${i + 1}`,
            prompt: sceneSpecs[i].prompt ?? prompt,
          },
        });
        cursor += dur;
      }

      await prisma.mediaAsset.update({
        where: { id: assetId },
        data: {
          status: MediaStatus.GENERATED,
          currentVariantId: variant.id,
          updatedAt: new Date(),
        },
      });
      if (organizationId) {
        await createNotification({
          organizationId,
          type: 'VIDEO_GENERATED',
          title: 'Đã render video xong',
          message: `Video (${rendered.totalDuration}s, ${sceneSpecs.length} scenes) đã lưu vào Media Library.`,
          resourceType: 'media',
          resourceId: assetId,
        });
      }
      console.log(`✅ Video ${assetId}: rendered (${rendered.totalDuration}s)`);
    } catch (error) {
      console.error(`❌ Video generate job failed for asset ${assetId}:`, error);
      await prisma.mediaAsset.update({
        where: { id: assetId },
        data: { status: MediaStatus.FAILED, updatedAt: new Date() },
      });
      throw error;
    }
  },
  { connection, concurrency: 1 },
);
videoGenerateWorker.on('error', (err) =>
  console.error('❌ Video generate worker error:', err),
);

// ============================================================
// Worker 4B: Queue 'video.fromImages' (Image to Video via FFmpeg)
// ============================================================
const imageToVideoWorker = new Worker(
  'video.fromImages',
  async (job) => {
    const {
      assetId,
      organizationId,
      images,
      durationPerImage,
      durations,
      motions,
      motion,
      transition,
      transitionDuration,
      width,
      height,
      textOverlay,
      subtitle,
      textPosition,
      textColor,
      textSize,
    } = job.data as {
      assetId: string;
      organizationId?: string;
      images: { assetId: string; storagePath: string }[];
      durationPerImage?: number;
      durations?: number[];
      motions?: string[];
      motion?: string;
      transition?: string;
      transitionDuration?: number;
      width: number;
      height: number;
      textOverlay?: string;
      subtitle?: string;
      textPosition?: string;
      textColor?: string;
      textSize?: number;
    };
    console.log(`🎞️ Processing video.fromImages job id=${job.id}, assetId=${assetId}`);

    try {
      // Mỗi job một thư mục riêng — không ghi đè giữa các job/người dùng.
      const dir = path.resolve(
        path.join(STORAGE_ROOT, 'videos', assetId, `run-${job.id ?? Date.now()}`),
      );
      fs.mkdirSync(dir, { recursive: true });

      const perImage = durationPerImage ?? 4;
      const sceneInputs = images.map((img, idx) => ({
        path: path.resolve(STORAGE_ROOT, img.storagePath),
        duration:
          durations?.[idx] !== undefined && durations[idx] > 0
            ? durations[idx]
            : perImage,
        motion: motions?.[idx] ?? motion ?? 'zoom_in',
        textOverlay: idx === 0 ? textOverlay : undefined,
      }));
      for (const s of sceneInputs) {
        if (!fs.existsSync(s.path)) {
          throw new Error(`Missing source image file: ${s.path}`);
        }
      }

      await job.updateProgress({ pct: 5, stage: 'Đang chuẩn hóa ảnh' });

      const rendered = await renderSlideshowFromImages({
        dir,
        images: sceneInputs,
        width,
        height,
        fps: 24,
        motion: motion ?? 'zoom_in',
        transition: transition ?? 'none',
        transitionDuration,
        subtitle,
        textPosition,
        textColor,
        textSize,
        onProgress: async (pct, stage) => {
          await job.updateProgress({ pct, stage });
        },
      });
      const stat = fs.statSync(rendered.filePath);

      // Đưa file ra vị trí ổn định theo asset (không phải thư mục run tạm).
      const finalPath = path.resolve(path.join(STORAGE_ROOT, 'videos', assetId, 'image-to-video.mp4'));
      fs.copyFileSync(rendered.filePath, finalPath);
      const finalThumb = path.resolve(path.join(STORAGE_ROOT, 'videos', assetId, 'thumb.jpg'));
      fs.copyFileSync(rendered.thumbPath, finalThumb);
      const finalStat = fs.statSync(finalPath);

      await job.updateProgress({ pct: 95, stage: 'Đang lưu Media Library' });

      const variant = await prisma.mediaVariant.create({
        data: {
          mediaAssetId: assetId,
          variantNumber: 1,
          storagePath: relStorage(finalPath),
          thumbnailPath: relStorage(finalThumb),
          fileName: 'image-to-video.mp4',
          mimeType: 'video/mp4',
          fileSize: finalStat.size,
          width,
          height,
          format: 'mp4',
          duration: rendered.totalDuration,
          fps: 24,
          codec: 'h264',
          bitrate: Math.round((finalStat.size * 8) / Math.max(1, rendered.totalDuration)),
          aiProvider: 'ffmpeg-image-to-video',
          aiModel: `${motion ?? 'zoom_in'}/${transition ?? 'none'}`,
        },
      });

      await prisma.mediaProvenance.upsert({
        where: { assetId },
        create: {
          assetId,
          source: 'ffmpeg-image-to-video',
          prompt: `FFmpeg Ken Burns (${motion ?? 'zoom_in'}, ${transition ?? 'none'}) từ ${images.length} ảnh`,
          aiProvider: 'ffmpeg',
          aiModel: motion ?? 'zoom_in',
        },
        update: {},
      });

      // Timeline thực tế có trừ overlap của transition.
      const td = transition && transition !== 'none' ? (transitionDuration ?? 0.6) : 0;
      let cursor = 0;
      for (let i = 0; i < sceneInputs.length; i++) {
        const dur = sceneInputs[i].duration;
        await prisma.videoScene.create({
          data: {
            mediaAssetId: assetId,
            sceneNumber: i + 1,
            startTime: cursor,
            endTime: cursor + dur,
            duration: dur,
            imageAssetId: images[i].assetId,
            description: `Ảnh #${i + 1} (${sceneInputs[i].motion})`,
          },
        });
        cursor += dur - (i < sceneInputs.length - 1 ? td : 0);
      }

      await prisma.mediaAsset.update({
        where: { id: assetId },
        data: {
          status: MediaStatus.GENERATED,
          currentVariantId: variant.id,
          updatedAt: new Date(),
        },
      });

      // Dọn thư mục run tạm sau khi đã copy file cuối.
      fs.rmSync(dir, { recursive: true, force: true });

      if (organizationId) {
        await createNotification({
          organizationId,
          type: 'VIDEO_GENERATED',
          title: 'Đã tạo video từ ảnh',
          message: `Video từ ${images.length} ảnh (${rendered.totalDuration}s) đã lưu vào Media Library.`,
          resourceType: 'media',
          resourceId: assetId,
        });
      }
      await job.updateProgress({ pct: 100, stage: 'Hoàn thành' });
      console.log(`✅ Image-to-Video ${assetId}: rendered (${rendered.totalDuration}s, ${stat.size} bytes)`);
    } catch (error) {
      console.error(`❌ video.fromImages failed:`, error);
      await prisma.mediaAsset.update({
        where: { id: assetId },
        data: { status: MediaStatus.FAILED, updatedAt: new Date() },
      });
      throw error;
    }
  },
  { connection, concurrency: Number(process.env['VIDEO_FROM_IMAGES_CONCURRENCY'] ?? 1) },
);
imageToVideoWorker.on('error', (err) =>
  console.error('❌ video.fromImages worker error:', err),
);

// ============================================================
// Worker 5: Queue 'video.toImage' — REAL FFmpeg frame extraction
// ============================================================
const videoToImageWorker = new Worker(
  'video.toImage',
  async (job) => {
    const {
      extractJobId,
      assetId,
      organizationId,
      method,
      interval,
      maxFrames,
      startTime,
      endTime,
      format,
    } = job.data as {
      extractJobId: string;
      assetId: string;
      organizationId?: string;
      method?: string;
      interval?: number;
      maxFrames?: number;
      startTime?: number;
      endTime?: number | null;
      format?: string;
    };
    console.log(`🎞️ Processing video.toImage job id=${job.id}, extractJobId=${extractJobId}`);

    try {
      await prisma.extractJob.update({
        where: { id: extractJobId },
        data: { status: 'PROCESSING', startedAt: new Date() },
      });

      const video = await prisma.mediaVariant.findFirst({
        where: { mediaAssetId: assetId },
        orderBy: { variantNumber: 'desc' },
      });
      if (!video) throw new Error(`Video variant not found for asset ${assetId}`);

      const videoPath = path.resolve(STORAGE_ROOT, video.storagePath);
      if (!fs.existsSync(videoPath)) {
        throw new Error(`Video file not found on disk: ${videoPath}`);
      }

      const probed = await probeVideo(videoPath);
      const realDuration = probed.duration > 0 ? probed.duration : video.duration ?? 10;
      const start = Math.max(0, startTime ?? 0);
      const end = endTime && endTime > start ? Math.min(endTime, realDuration) : realDuration;
      const span = Math.max(0.5, end - start);
      const limit = Math.min(Math.max(maxFrames ?? 20, 1), 60);
      const step =
        method === 'ALL'
          ? Math.max(span / limit, 0.25)
          : Math.max(interval ?? 2, 0.5);

      const timestamps: number[] = [];
      for (let t = start; t < end && timestamps.length < limit; t += step) {
        timestamps.push(Number(t.toFixed(2)));
      }
      if (timestamps.length === 0) timestamps.push(start);

      const outExt = ['jpg', 'png', 'webp'].includes(format ?? 'jpg')
        ? (format as string)
        : 'jpg';
      const dir = path.join(STORAGE_ROOT, 'frames', extractJobId);
      fs.mkdirSync(dir, { recursive: true });

      await prisma.videoFrame.deleteMany({ where: { jobId: extractJobId } });

      let extracted = 0;
      for (let i = 0; i < timestamps.length; i++) {
        const ts = timestamps[i];
        const fileName = `frame-${i}.${outExt}`;
        const filePath = path.join(dir, fileName);

        await runFfmpeg([
          '-y',
          '-ss',
          String(ts),
          '-i',
          videoPath,
          '-vframes',
          '1',
          '-q:v',
          '2',
          filePath,
        ]);

        if (!fs.existsSync(filePath)) continue;
        const stat = fs.statSync(filePath);
        // Heuristic visual detail score based on compressed byte density (bytes per pixel)
        const pixels = Math.max(1, probed.width * probed.height);
        const density = (stat.size * 8) / pixels;
        const sharpnessEstimate = Math.min(99, Math.round(density * 140));

        await prisma.videoFrame.create({
          data: {
            assetId,
            jobId: extractJobId,
            frameNumber: i,
            timestamp: ts,
            storagePath: relStorage(filePath),
            thumbnailPath: relStorage(filePath),
            width: probed.width,
            height: probed.height,
            blurScore: sharpnessEstimate,
            brightnessScore: null,
            contrastScore: null,
            fileSize: stat.size,
            selected: method === 'SMART' ? sharpnessEstimate >= 45 : false,
          },
        });
        extracted++;
      }

      await prisma.extractJob.update({
        where: { id: extractJobId },
        data: {
          status: 'COMPLETED',
          totalFrames: timestamps.length,
          extractedFrames: extracted,
          completedAt: new Date(),
        },
      });
      if (organizationId) {
        await createNotification({
          organizationId,
          type: 'FRAMES_EXTRACTED',
          title: 'Trích xuất frame hoàn tất',
          message: `Đã trích xuất ${extracted} khung hình thực tế từ video.`,
          resourceType: 'extractJob',
          resourceId: extractJobId,
        });
      }
      console.log(`✅ ExtractJob ${extractJobId}: ${extracted} real frames extracted via FFmpeg`);
    } catch (error) {
      console.error('❌ video.toImage job failed:', error);
      await prisma.extractJob.update({
        where: { id: extractJobId },
        data: {
          status: 'FAILED',
          error: String(error),
          completedAt: new Date(),
        },
      });
      throw error;
    }
  },
  { connection },
);
videoToImageWorker.on('error', (err) =>
  console.error('❌ video.toImage worker error:', err),
);

// ============================================================
// Worker 6: Queue 'publishing.publish'
// ============================================================
interface PublishChannelConfig {
  pageId?: string;
  accessToken?: string;
  groupId?: string;
}

async function publishToFacebook(
  cfg: PublishChannelConfig,
  message: string,
  mediaFiles: { path: string; mimeType: string }[],
): Promise<{ externalId: string; url?: string }> {
  const graphVersion =
    (process.env as Record<string, string | undefined>)['FACEBOOK_GRAPH_VERSION'] ??
    'v21.0';
  const proxy = pickProxy();
  if (proxy) {
    console.log(`   🛡️ Proxy configured: ${proxy.replace(/\/\/.*@/, '//***@')}`);
  }
  const token = cfg.accessToken ? decryptSecret(cfg.accessToken) : '';
  if (!cfg.pageId || !token) {
    throw new Error('Thiếu pageId hoặc accessToken cho Facebook Page');
  }

  const base = `https://graph.facebook.com/${graphVersion}`;

  // Case 1: Single Video
  if (
    mediaFiles.length === 1 &&
    /\.(mp4|mov|webm)$/i.test(mediaFiles[0].path)
  ) {
    const form = new FormData();
    form.append('access_token', token);
    form.append('description', message);
    const buf = fs.readFileSync(mediaFiles[0].path);
    form.append(
      'source',
      new Blob([new Uint8Array(buf)], { type: 'video/mp4' }),
      path.basename(mediaFiles[0].path),
    );
    const res = await fetch(`${base}/${cfg.pageId}/videos`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(300_000),
    });
    const json = (await res.json()) as { id?: string; error?: { message: string } };
    if (!res.ok || json.error || !json.id) {
      throw new Error(`Facebook Video API error: ${json.error?.message ?? res.status}`);
    }
    return {
      externalId: json.id,
      url: `https://facebook.com/${cfg.pageId}/videos/${json.id}`,
    };
  }

  // Case 2: Multiple Photos -> upload unpublished photos then attach to /feed
  const images = mediaFiles.filter((m) => /\.(jpg|jpeg|png|webp|gif)$/i.test(m.path));
  if (images.length > 1) {
    const attachedIds: string[] = [];
    for (const img of images.slice(0, 10)) {
      const form = new FormData();
      form.append('access_token', token);
      form.append('published', 'false');
      const buf = fs.readFileSync(img.path);
      form.append(
        'source',
        new Blob([new Uint8Array(buf)], { type: img.mimeType || 'image/jpeg' }),
        path.basename(img.path),
      );
      const upRes = await fetch(`${base}/${cfg.pageId}/photos`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(120_000),
      });
      const upJson = (await upRes.json()) as { id?: string; error?: { message: string } };
      if (!upRes.ok || upJson.error || !upJson.id) {
        throw new Error(`Facebook multi-photo upload error: ${upJson.error?.message ?? upRes.status}`);
      }
      attachedIds.push(upJson.id);
    }

    const feedBody = new URLSearchParams();
    feedBody.set('access_token', token);
    feedBody.set('message', message);
    attachedIds.forEach((id, idx) => {
      feedBody.set(`attached_media[${idx}]`, JSON.stringify({ media_fbid: id }));
    });
    const feedRes = await fetch(`${base}/${cfg.pageId}/feed`, {
      method: 'POST',
      body: feedBody,
      signal: AbortSignal.timeout(60_000),
    });
    const feedJson = (await feedRes.json()) as { id?: string; error?: { message: string } };
    if (!feedRes.ok || feedJson.error || !feedJson.id) {
      throw new Error(`Facebook feed post error: ${feedJson.error?.message ?? feedRes.status}`);
    }
    return {
      externalId: feedJson.id,
      url: `https://facebook.com/${feedJson.id}`,
    };
  }

  // Case 3: Single Photo
  if (images.length === 1) {
    const form = new FormData();
    form.append('access_token', token);
    form.append('caption', message);
    const buf = fs.readFileSync(images[0].path);
    form.append(
      'source',
      new Blob([new Uint8Array(buf)], { type: images[0].mimeType || 'image/jpeg' }),
      path.basename(images[0].path),
    );
    const res = await fetch(`${base}/${cfg.pageId}/photos`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(120_000),
    });
    const json = (await res.json()) as { id?: string; post_id?: string; error?: { message: string } };
    if (!res.ok || json.error || (!json.id && !json.post_id)) {
      throw new Error(`Facebook Photo API error: ${json.error?.message ?? res.status}`);
    }
    const postId = json.post_id ?? json.id!;
    return {
      externalId: postId,
      url: `https://facebook.com/${postId}`,
    };
  }

  // Case 4: Text Only
  const body = new URLSearchParams();
  body.set('access_token', token);
  body.set('message', message);
  const res = await fetch(`${base}/${cfg.pageId}/feed`, {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(60_000),
  });
  const json = (await res.json()) as { id?: string; error?: { message: string } };
  if (!res.ok || json.error || !json.id) {
    throw new Error(`Facebook Feed API error: ${json.error?.message ?? res.status}`);
  }
  return {
    externalId: json.id,
    url: `https://facebook.com/${json.id}`,
  };
}

const publishingPublishWorker = new Worker(
  'publishing.publish',
  async (job) => {
    const { publishingJobId } = job.data as { publishingJobId: string };
    console.log(`📤 Processing publishing.publish job id=${job.id}, publishingJobId=${publishingJobId}`);

    const pubJob = await prisma.publishingJob.findUnique({
      where: { id: publishingJobId },
      include: {
        channel: true,
        content: {
          include: {
            versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
          },
        },
      },
    });
    if (!pubJob) throw new Error(`PublishingJob ${publishingJobId} not found`);
    if (pubJob.status === 'CANCELLED') {
      console.log(`⏹️ PublishingJob ${publishingJobId} was CANCELLED, skipping.`);
      return;
    }
    if (pubJob.status === 'PUBLISHED') {
      console.log(`ℹ️ PublishingJob ${publishingJobId} already PUBLISHED, skipping duplicate.`);
      return;
    }

    try {
      await prisma.publishingJob.update({
        where: { id: publishingJobId },
        data: { status: 'PROCESSING', startedAt: new Date() },
      });

      const cfg = (pubJob.channel.config ?? {}) as PublishChannelConfig;
      const baseText =
        pubJob.captionOverride ||
        pubJob.content.versions?.[0]?.body ||
        pubJob.content.title;
      const parts = [baseText, pubJob.content.cta, pubJob.content.hashtags].filter(
        Boolean,
      );
      const rawMessage = parts.join('\n\n');

      const cleaned = cleanTextForFacebook(rawMessage);
      await randomDelay(2000, 6000);

      const usages = await prisma.mediaUsage.findMany({
        where: { contentId: pubJob.content.id },
        include: { mediaAsset: { include: { variants: true } } },
        take: 10,
      });
      const mediaFiles: { path: string; mimeType: string }[] = [];
      for (const u of usages) {
        const variant =
          u.mediaAsset.variants.find((v) => v.id === u.mediaAsset.currentVariantId) ??
          u.mediaAsset.variants[0];
        if (variant) {
          const full = path.resolve(STORAGE_ROOT, variant.storagePath);
          if (fs.existsSync(full)) {
            mediaFiles.push({ path: full, mimeType: variant.mimeType });
          }
        }
      }

      let externalId: string;
      let url: string | undefined;

      if (pubJob.channel.type === 'facebook') {
        if (!cfg.accessToken || !cfg.pageId) {
          throw new Error('Kênh Facebook chưa cấu hình Page ID / Access Token');
        }
        const result = await publishToFacebook(cfg, cleaned.text, mediaFiles);
        externalId = result.externalId;
        url = result.url;
      } else if (pubJob.channel.type === 'mock') {
        await new Promise((r) => setTimeout(r, 800));
        externalId = `mock-${crypto.randomBytes(6).toString('hex')}`;
        url = `https://mock.example.com/mock/${externalId}`;
      } else if (pubJob.channel.type === 'facebook_group_mock') {
        // Facebook Group: Graph API bên thứ ba bị Meta thu hẹp/rất hạn chế.
        // Mock executor chỉ chứng minh scheduler đến giờ kích hoạt;
        // đăng thật cần browser-agent trên phiên của chính người dùng
        // hoặc bán tự động có duyệt, tuân thủ điều khoản nền tảng.
        await new Promise((r) => setTimeout(r, 500));
        externalId = `group-mock-${crypto.randomBytes(6).toString('hex')}`;
        url = `https://mock.example.com/facebook-group/${externalId}`;
      } else if (pubJob.channel.type === 'classified_mock') {
        // Web rao vặt/marketplace kiểu Chợ Tốt: CHỈ gửi mock.
        // Đăng thật cần API chính thức hoặc browser-agent trên phiên
        // đăng nhập của chính người dùng, tuân thủ điều khoản nền tảng;
        // không bypass captcha/chống bot, không spam đăng trùng.
        await new Promise((r) => setTimeout(r, 800));
        externalId = `listing-mock-${crypto.randomBytes(6).toString('hex')}`;
        url = `https://mock.example.com/listing/${externalId}`;
      } else {
        throw new Error(`Chưa hỗ trợ đăng thực tế cho kênh loại "${pubJob.channel.type}"`);
      }

      const now = new Date();
      await prisma.publishingJob.update({
        where: { id: publishingJobId },
        data: {
          status: 'PUBLISHED',
          publishedAt: now,
          completedAt: now,
          error: null,
          content: { update: { status: 'PUBLISHED' } },
        },
      });
      await prisma.publishingResult.create({
        data: {
          jobId: publishingJobId,
          externalId,
          url,
          response: { ok: true, cleaned: cleaned.changed, channelType: pubJob.channel.type, isMock: pubJob.channel.type.includes('mock'), executor: pubJob.channel.type.includes('mock') ? 'mock' : 'real' } as object,
        },
      });
      await createNotification({
        organizationId: pubJob.organizationId,
        type: 'PUBLISHING_SUCCESS',
        title: 'Đăng bài thành công',
        message: `Bài "${pubJob.content.title}" đã đăng lên ${pubJob.channel.name}.`,
        resourceType: 'publishingJob',
        resourceId: publishingJobId,
      });
      console.log(`✅ PublishingJob ${publishingJobId}: PUBLISHED (${externalId})`);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      console.error(`❌ Publish job failed for ${publishingJobId}:`, errMsg);
      await prisma.publishingJob.update({
        where: { id: publishingJobId },
        data: {
          status: 'FAILED',
          error: errMsg,
          retryCount: { increment: 1 },
          completedAt: new Date(),
        },
      });
      await createNotification({
        organizationId: pubJob.organizationId,
        type: 'PUBLISHING_FAILED',
        title: 'Đăng bài thất bại',
        message: `Bài "${pubJob.content.title}" lỗi: ${errMsg}`,
        resourceType: 'publishingJob',
        resourceId: publishingJobId,
      });
      throw error;
    }
  },
  { connection, concurrency: 1 },
);
publishingPublishWorker.on('error', (err) =>
  console.error('❌ Publishing worker error:', err),
);

// ============================================================
// Worker 7: Queue 'quality.check'
// ============================================================
const qualityCheckWorker = new Worker(
  'quality.check',
  async (job) => {
    const { checkId } = job.data as { checkId: string };
    console.log(`🔍 Processing quality.check job id=${job.id}, checkId=${checkId}`);

    try {
      await prisma.qualityCheck.update({
        where: { id: checkId },
        data: { status: 'RUNNING' },
      });

      const check = await prisma.qualityCheck.findUnique({
        where: { id: checkId },
        include: {
          content: {
            include: {
              versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
            },
          },
        },
      });
      if (!check) throw new Error(`QualityCheck ${checkId} not found`);

      const body = check.content?.versions[0]?.body ?? '';
      await prisma.qualityIssue.deleteMany({ where: { checkId } });
      const issues: { rule: string; severity: string; message: string }[] = [];

      if (body.trim().length < 80) {
        issues.push({
          rule: 'text-length',
          severity: 'WARNING',
          message: `Nội dung quá ngắn (${body.trim().length} ký tự < 80)`,
        });
      }
      if (body.length > 5000) {
        issues.push({
          rule: 'text-length-max',
          severity: 'WARNING',
          message: `Nội dung quá dài (${body.length} > 5000 ký tự)`,
        });
      }

      const linkCount = (body.match(/https?:\/\//g) ?? []).length;
      if (linkCount > 3) {
        issues.push({
          rule: 'text-links',
          severity: 'WARNING',
          message: `Quá nhiều liên kết ngoài (${linkCount} > 3) có thể giảm phân phối Facebook`,
        });
      }

      const cleaned = cleanTextForFacebook(body);
      if (cleaned.changed && cleaned.removed.length > 0) {
        issues.push({
          rule: 'policy-keywords',
          severity: 'ERROR',
          message: `Phát hiện cụm từ dễ bị gắn cờ spam/chính sách: ${cleaned.removed.join(', ')}`,
        });
      }

      const hasHashtag = /#[\p{L}\p{N}_]+/u.test(body) || Boolean(check.content?.hashtags);
      if (!hasHashtag) {
        issues.push({
          rule: 'hashtag-missing',
          severity: 'INFO',
          message: 'Chưa có hashtag — nên bổ sung 3–5 hashtag liên quan',
        });
      }

      for (const issue of issues) {
        await prisma.qualityIssue.create({
          data: { checkId, ...issue, metadata: {} as object },
        });
      }
      const penalty = issues.reduce(
        (acc, i) => acc + (i.severity === 'ERROR' ? 25 : i.severity === 'WARNING' ? 15 : 5),
        0,
      );
      const score = Math.max(0, 100 - penalty);
      const hasError = issues.some((i) => i.severity === 'ERROR');
      await prisma.qualityCheck.update({
        where: { id: checkId },
        data: { status: hasError ? 'FAILED' : 'PASSED', score },
      });
      console.log(`✅ QualityCheck ${checkId}: score=${score}, issues=${issues.length}`);
    } catch (error) {
      console.error(`❌ Quality check job failed for check ${checkId}:`, error);
      await prisma.qualityCheck.update({
        where: { id: checkId },
        data: { status: 'FAILED', score: 0 },
      });
      throw error;
    }
  },
  { connection },
);
qualityCheckWorker.on('error', (err) =>
  console.error('❌ Quality worker error:', err),
);


// ============================================================
// Worker 8: Queue 'creative.pipeline'
// Điều phối 6 chức năng AI Creative Studio thành dây chuyền:
// Content Studio -> Image Studio -> Image to Video
// -> Video to Image (thumbnail) -> Media Library -> Publishing chờ duyệt.
// Mỗi khâu tái dùng queue/module sẵn có và chờ trạng thái trong DB.
// ============================================================
const pipelineContentQueue = new Queue('content.generate', { connection });
const pipelineImageQueue = new Queue('image.generate', { connection });
const pipelineVideoQueue = new Queue('video.fromImages', { connection });
const pipelineExtractQueue = new Queue('video.toImage', { connection });

const PIPELINE_ASPECT: Record<string, { width: number; height: number }> = {
  '1:1': { width: 1024, height: 1024 },
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '4:5': { width: 896, height: 1120 },
  '4:3': { width: 1024, height: 768 },
  '3:4': { width: 768, height: 1024 },
};

async function pipelineWait<T>(
  label: string,
  check: () => Promise<T | null>,
  timeoutMs = 300_000,
): Promise<T> {
  const started = Date.now();
  for (;;) {
    const result = await check();
    if (result) return result;
    if (Date.now() - started > timeoutMs) {
      throw new Error(`Pipeline timeout ở khâu ${label} sau ${Math.round(timeoutMs / 1000)}s`);
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
}

type PipelineStep = {
  step: string;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';
  detail?: unknown;
  at: string;
};

const creativePipelineWorker = new Worker(
  'creative.pipeline',
  async (job) => {
    const data = job.data as {
      scheduled?: boolean;
      contentId?: string;
      organizationId: string;
      userId?: string;
      brandId?: string;
      campaignId?: string;
      topicPool?: string[];
      channelId?: string;
      aspectRatio?: string;
      withImage?: boolean;
      withVideo?: boolean;
      withThumbnail?: boolean;
      createPublishingJob?: boolean;
    };
    const organizationId = data.organizationId;
    const aspectRatio = data.aspectRatio ?? '9:16';
    const dims = PIPELINE_ASPECT[aspectRatio] ?? PIPELINE_ASPECT['9:16'];
    const steps: PipelineStep[] = [];
    let contentId = data.contentId;

    const record = async (
      step: string,
      status: PipelineStep['status'],
      detail?: unknown,
    ) => {
      steps.push({ step, status, detail, at: new Date().toISOString() });
      if (!contentId) return;
      const current = await prisma.content.findUnique({
        where: { id: contentId },
        select: { aiMetadata: true },
      });
      const metadata = ((current?.aiMetadata ?? {}) as Record<string, unknown>) || {};
      const pipeline = ((metadata['pipeline'] ?? {}) as Record<string, unknown>) || {};
      await prisma.content.update({
        where: { id: contentId },
        data: {
          aiMetadata: {
            ...metadata,
            pipeline: {
              ...pipeline,
              status:
                status === 'FAILED'
                  ? 'FAILED'
                  : step === 'publishing' && status === 'COMPLETED'
                    ? 'COMPLETED'
                    : 'RUNNING',
              steps,
              updatedAt: new Date().toISOString(),
            },
          } as object,
        },
      });
    };

    try {
      // Khâu 0 (lịch tự động): tự chọn chủ đề + tạo content, không cần người dùng.
      if (!contentId) {
        const brand = data.brandId
          ? await prisma.brand.findFirst({
              where: { id: data.brandId, organizationId },
            })
          : await prisma.brand.findFirst({
              where: { organizationId },
              orderBy: { createdAt: 'asc' },
            });
        const recent = await prisma.content.findMany({
          where: { organizationId, ...(brand ? { brandId: brand.id } : {}) },
          orderBy: { createdAt: 'desc' },
          take: 30,
          select: { title: true },
        });
        const picked = pickAutoTopic({
          brand,
          topicPool: data.topicPool,
          recentTitles: recent.map((r) => r.title),
        });
        const created = await prisma.content.create({
          data: {
            organizationId,
            userId: data.userId,
            brandId: brand?.id,
            campaignId: data.campaignId || undefined,
            title: picked.title,
            prompt: picked.prompt,
            status: 'DRAFT',
            aiMetadata: {
              pipeline: {
                status: 'RUNNING',
                scheduled: true,
                topic: picked.topic,
                angle: picked.angle,
                topicSource: picked.source,
                imagePrompt: picked.imagePrompt,
                steps: [],
              },
            } as object,
          },
        });
        contentId = created.id;
        data.brandId = brand?.id;
        await record('auto-topic', 'COMPLETED', {
          topic: picked.topic,
          angle: picked.angle,
          topicSource: picked.source,
        });
      }

      const content = await prisma.content.findUnique({ where: { id: contentId } });
      if (!content) throw new Error(`Content ${contentId} không tồn tại`);
      const metadata = ((content.aiMetadata ?? {}) as Record<string, unknown>) || {};
      const pipelineMeta = ((metadata['pipeline'] ?? {}) as Record<string, unknown>) || {};
      const imagePrompt =
        (pipelineMeta['imagePrompt'] as string) ||
        `Ảnh minh họa bài đăng Facebook: ${content.title}`;

      // Khâu 1: Content Studio viết bài.
      await record('content', 'RUNNING');
      await pipelineContentQueue.add(
        'generate',
        {
          contentId,
          organizationId,
          brandId: data.brandId ?? content.brandId ?? undefined,
          prompt: content.prompt,
          variantsCount: 1,
          temperature: 0.7,
        },
        { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
      );
      const written = await pipelineWait('content', async () => {
        const c = await prisma.content.findUnique({
          where: { id: contentId },
          include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
        });
        if (!c) throw new Error('Content biến mất trong lúc pipeline chạy');
        if (c.status === 'FAILED') throw new Error('Content Studio viết bài thất bại');
        return c.status === 'GENERATED' && c.versions[0] ? c : null;
      });
      const version = written.versions[0];
      await record('content', 'COMPLETED', {
        versionId: version.id,
        provider: version.aiProvider,
        model: version.aiModel,
        isMock: version.aiProvider === 'mock',
        bodyChars: version.body.length,
      });

      // Khâu 2: Image Studio sinh ảnh minh họa -> Media Library.
      let imageAssetId: string | undefined;
      if (data.withImage ?? true) {
        await record('image', 'RUNNING');
        const asset = await prisma.mediaAsset.create({
          data: {
            organizationId,
            brandId: data.brandId ?? content.brandId ?? undefined,
            type: 'IMAGE',
            status: 'GENERATING',
            title: `Ảnh minh họa: ${content.title}`.slice(0, 120),
            prompt: imagePrompt,
            tags: ['creative-pipeline'],
          },
        });
        imageAssetId = asset.id;
        await pipelineImageQueue.add(
          'generate',
          {
            mediaAssetId: asset.id,
            organizationId,
            prompt: imagePrompt,
            variantsCount: 1,
            aspectRatio,
            width: dims.width,
            height: dims.height,
          },
          { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
        );
        const image = await pipelineWait('image', async () => {
          const a = await prisma.mediaAsset.findUnique({
            where: { id: asset.id },
            include: { variants: true },
          });
          if (!a) throw new Error('Image asset biến mất trong lúc pipeline chạy');
          if (a.status === 'FAILED') throw new Error('Image Studio tạo ảnh thất bại');
          return a.status === 'GENERATED' && a.variants.length > 0 ? a : null;
        });
        const variant =
          image.variants.find((v) => v.id === image.currentVariantId) ??
          image.variants[0];
        await prisma.mediaUsage.upsert({
          where: {
            mediaAssetId_contentId_role: {
              mediaAssetId: image.id,
              contentId,
              role: 'hero',
            },
          },
          create: { mediaAssetId: image.id, contentId, role: 'hero' },
          update: {},
        });
        await record('image', 'COMPLETED', {
          assetId: image.id,
          provider: variant.aiProvider,
          model: variant.aiModel,
          isMock: (variant.aiProvider ?? '').includes('mock'),
          storagePath: variant.storagePath,
        });
      } else {
        await record('image', 'SKIPPED');
      }

      // Khâu 3: Image to Video (Video Studio) render video từ ảnh.
      let videoAssetId: string | undefined;
      if ((data.withVideo ?? true) && imageAssetId) {
        await record('video', 'RUNNING');
        const image = await prisma.mediaAsset.findUnique({
          where: { id: imageAssetId },
          include: { variants: true },
        });
        const imageVariant =
          image?.variants.find((v) => v.id === image.currentVariantId) ??
          image?.variants[0];
        if (!image || !imageVariant) throw new Error('Ảnh minh họa chưa sẵn sàng để làm video');
        const video = await prisma.mediaAsset.create({
          data: {
            organizationId,
            brandId: data.brandId ?? content.brandId ?? undefined,
            type: 'VIDEO',
            status: 'GENERATING',
            title: `Video: ${content.title}`.slice(0, 120),
            prompt: `Image-to-Video từ ảnh minh họa của bài "${content.title}"`,
            tags: ['creative-pipeline'],
          },
        });
        videoAssetId = video.id;
        await pipelineVideoQueue.add(
          'fromImages',
          {
            assetId: video.id,
            organizationId,
            images: [{ assetId: image.id, storagePath: imageVariant.storagePath }],
            durations: [5],
            motions: ['zoom_in'],
            transition: 'none',
            transitionDuration: 0,
            width: dims.width,
            height: dims.height,
            textOverlay: content.title.slice(0, 60),
            textPosition: 'bottom',
            textColor: 'white',
          },
          { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
        );
        const rendered = await pipelineWait('video', async () => {
          const a = await prisma.mediaAsset.findUnique({
            where: { id: video.id },
            include: { variants: true },
          });
          if (!a) throw new Error('Video asset biến mất trong lúc pipeline chạy');
          if (a.status === 'FAILED') throw new Error('Image to Video render thất bại');
          return a.status === 'GENERATED' && a.variants.length > 0 ? a : null;
        });
        const variant =
          rendered.variants.find((v) => v.id === rendered.currentVariantId) ??
          rendered.variants[0];
        await prisma.mediaUsage.upsert({
          where: {
            mediaAssetId_contentId_role: {
              mediaAssetId: rendered.id,
              contentId,
              role: 'video',
            },
          },
          create: { mediaAssetId: rendered.id, contentId, role: 'video' },
          update: {},
        });
        await record('video', 'COMPLETED', {
          assetId: rendered.id,
          provider: variant.aiProvider,
          storagePath: variant.storagePath,
          thumbnailPath: variant.thumbnailPath,
          duration: variant.duration,
          fileSize: variant.fileSize,
        });
      } else {
        await record('video', 'SKIPPED', {
          reason: imageAssetId ? 'withVideo=false' : 'không có ảnh minh họa',
        });
      }

      // Khâu 4: Video to Image trích thumbnail -> Media Library.
      if ((data.withThumbnail ?? true) && videoAssetId) {
        await record('thumbnail', 'RUNNING');
        const extractJob = await prisma.extractJob.create({
          data: {
            assetId: videoAssetId,
            method: 'INTERVAL',
            config: { interval: 2, maxFrames: 3, startTime: 0, format: 'jpg' } as object,
            status: 'PENDING',
          },
        });
        await pipelineExtractQueue.add(
          'extract',
          {
            extractJobId: extractJob.id,
            assetId: videoAssetId,
            organizationId,
            method: 'INTERVAL',
            interval: 2,
            maxFrames: 3,
            startTime: 0,
            endTime: null,
            format: 'jpg',
          },
          { attempts: 2, backoff: { type: 'exponential', delay: 3000 } },
        );
        const frames = await pipelineWait('thumbnail', async () => {
          const j = await prisma.extractJob.findUnique({ where: { id: extractJob.id } });
          if (!j) throw new Error('Extract job biến mất trong lúc pipeline chạy');
          if (j.status === 'FAILED') {
            throw new Error(`Video to Image thất bại: ${j.error ?? 'không rõ lỗi'}`);
          }
          if (j.status !== 'COMPLETED') return null;
          const rows = await prisma.videoFrame.findMany({
            where: { jobId: extractJob.id },
            orderBy: { frameNumber: 'asc' },
          });
          return rows.length > 0 ? rows : null;
        });
        const frame = frames[Math.min(1, frames.length - 1)];
        await prisma.videoFrame.update({
          where: { id: frame.id },
          data: { selected: true },
        });
        const thumb = await prisma.mediaAsset.create({
          data: {
            organizationId,
            brandId: data.brandId ?? content.brandId ?? undefined,
            type: 'IMAGE',
            status: 'GENERATED',
            title: `Thumbnail: ${content.title}`.slice(0, 120),
            prompt: `Frame từ video ${videoAssetId} @ ${frame.timestamp.toFixed(1)}s`,
            tags: ['creative-pipeline', 'thumbnail'],
          },
        });
        const thumbVariant = await prisma.mediaVariant.create({
          data: {
            mediaAssetId: thumb.id,
            variantNumber: 1,
            storagePath: frame.storagePath,
            fileName: `thumbnail-${frame.frameNumber}.jpg`,
            mimeType: 'image/jpeg',
            fileSize: frame.fileSize,
            width: frame.width,
            height: frame.height,
            format: 'jpg',
            aiProvider: 'ffmpeg-extract',
            aiModel: 'video-frame',
          },
        });
        await prisma.mediaAsset.update({
          where: { id: thumb.id },
          data: { currentVariantId: thumbVariant.id },
        });
        await prisma.videoFrame.update({
          where: { id: frame.id },
          data: { convertedAssetId: thumb.id },
        });
        await prisma.mediaUsage.upsert({
          where: {
            mediaAssetId_contentId_role: {
              mediaAssetId: thumb.id,
              contentId,
              role: 'thumbnail',
            },
          },
          create: { mediaAssetId: thumb.id, contentId, role: 'thumbnail' },
          update: {},
        });
        await record('thumbnail', 'COMPLETED', {
          assetId: thumb.id,
          frameId: frame.id,
          storagePath: frame.storagePath,
          framesExtracted: frames.length,
        });
      } else {
        await record('thumbnail', 'SKIPPED', {
          reason: videoAssetId ? 'withThumbnail=false' : 'không có video',
        });
      }

      // Khâu 5: Quality check trước khi chờ duyệt.
      await record('quality', 'RUNNING');
      const check = await prisma.qualityCheck.create({
        data: { organizationId, contentId, status: 'PENDING' },
      });
      await qualityQueue.add('check', { checkId: check.id });
      const quality = await pipelineWait(
        'quality',
        async () => {
          const c = await prisma.qualityCheck.findUnique({
            where: { id: check.id },
            include: { issues: true },
          });
          if (!c) throw new Error('Quality check biến mất trong lúc pipeline chạy');
          return c.status === 'PASSED' || c.status === 'FAILED' ? c : null;
        },
        120_000,
      );
      await record('quality', 'COMPLETED', {
        checkId: quality.id,
        status: quality.status,
        score: quality.score,
        issues: quality.issues.map((i) => i.rule),
      });

      // Khâu 6: Publishing job chờ duyệt (không tự đăng khi chưa duyệt).
      await prisma.content.update({
        where: { id: contentId },
        data: { status: 'NEEDS_REVIEW' },
      });
      if (data.createPublishingJob ?? true) {
        const channel = data.channelId
          ? await prisma.publishingChannel.findFirst({
              where: { id: data.channelId, organizationId },
            })
          : await prisma.publishingChannel.findFirst({
              where: { organizationId, type: 'mock' },
              orderBy: { createdAt: 'asc' },
            });
        if (channel) {
          const existing = await prisma.publishingJob.findFirst({
            where: {
              organizationId,
              contentId,
              channelId: channel.id,
              status: { in: ['PENDING', 'PROCESSING'] },
            },
          });
          const pubJob =
            existing ??
            (await prisma.publishingJob.create({
              data: {
                organizationId,
                contentId,
                channelId: channel.id,
                status: 'PENDING',
                idempotencyKey: `creative-pipeline-${contentId}-${channel.id}`,
              },
            }));
          await record('publishing', 'COMPLETED', {
            publishingJobId: pubJob.id,
            channelId: channel.id,
            channelType: channel.type,
            status: pubJob.status,
            note: 'Chờ duyệt, chưa đăng',
          });
        } else {
          await record('publishing', 'COMPLETED', {
            publishingJobId: null,
            note: 'Chưa có kênh đăng (kể cả mock), bài ở trạng thái NEEDS_REVIEW',
          });
        }
      } else {
        await record('publishing', 'COMPLETED', {
          publishingJobId: null,
          note: 'createPublishingJob=false, bài ở trạng thái NEEDS_REVIEW',
        });
      }

      await createNotification({
        organizationId,
        type: 'CREATIVE_PIPELINE_DONE',
        title: 'Pipeline sáng tạo hoàn tất, chờ duyệt',
        message: `Bài "${content.title}" đã có nội dung, ảnh/video/thumbnail trong Media Library và đang chờ duyệt.`,
        resourceType: 'content',
        resourceId: contentId,
      });
      console.log(`✅ Creative pipeline done content=${contentId}`);
      return { contentId, steps };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`❌ Creative pipeline failed content=${contentId}:`, error);
      await record('pipeline', 'FAILED', { error: message }).catch(() => undefined);
      if (contentId) {
        await prisma.content
          .update({ where: { id: contentId }, data: { status: 'FAILED' } })
          .catch(() => undefined);
      }
      await createNotification({
        organizationId,
        type: 'JOB_FAILED',
        title: 'Pipeline sáng tạo thất bại',
        message,
        resourceType: 'content',
        resourceId: contentId,
      });
      throw error;
    }
  },
  { connection, concurrency: 1 },
);
creativePipelineWorker.on('error', (err) =>
  console.error('❌ Creative pipeline worker error:', err),
);


const allWorkers = [
  defaultWorker,
  contentGenerateWorker,
  imageGenerateWorker,
  videoGenerateWorker,
  imageToVideoWorker,
  videoToImageWorker,
  publishingPublishWorker,
  qualityCheckWorker,
  creativePipelineWorker,
];

async function shutdown() {
  console.log('🔄 Shutting down workers...');
  await Promise.all(allWorkers.map((w) => w.close()));
  await qualityQueue.close();
  await Promise.all([pipelineContentQueue.close(), pipelineImageQueue.close(), pipelineVideoQueue.close(), pipelineExtractQueue.close()]);
  await prisma.$disconnect();
  await connection.quit();
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

function cleanTempDir(dir: string, maxAgeMs: number) {
  if (!fs.existsSync(dir)) return;
  const now = Date.now();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    try {
      const stat = fs.statSync(full);
      if (now - stat.mtimeMs > maxAgeMs) {
        fs.rmSync(full, { recursive: true, force: true });
      }
    } catch {
      // ignore
    }
  }
}
setInterval(() => {
  try {
    cleanTempDir(path.join(STORAGE_ROOT, 'temporary'), 24 * 3600_000);
    cleanTempDir(path.join(STORAGE_ROOT, 'frames'), 7 * 24 * 3600_000);
  } catch (err) {
    console.error('[cleanup] failed:', err);
  }
}, 30 * 60 * 1000).unref();

console.log(
  '🚀 All 9 workers started: default, content.generate, image.generate, video.generate, video.fromImages, video.toImage (FFmpeg), publishing.publish, quality.check, creative.pipeline',
);
