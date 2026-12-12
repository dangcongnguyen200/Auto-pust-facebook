import * as fs from 'fs';
import { spawn } from 'child_process';

function getFfmpegBin(): string {
  return (process.env as Record<string, string | undefined>)['FFMPEG_PATH'] || 'ffmpeg';
}

function getFfprobeBin(): string {
  return (process.env as Record<string, string | undefined>)['FFPROBE_PATH'] || 'ffprobe';
}

const POLLINATIONS_TOKENS = (process.env['POLLINATIONS_TOKENS'] ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
let tokenCursor = 0;

function nextToken(): string | undefined {
  if (POLLINATIONS_TOKENS.length === 0) return undefined;
  const t = POLLINATIONS_TOKENS[tokenCursor % POLLINATIONS_TOKENS.length];
  tokenCursor++;
  return t;
}

export async function generateImagePollinations(
  prompt: string,
  width: number,
  height: number,
  seed: number,
  model = 'flux',
): Promise<Buffer> {
  const url =
    `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}` +
    `?width=${width}&height=${height}&seed=${seed}&model=${model}&nologo=true&enhance=true`;
  const maxAttempts = Math.max(POLLINATIONS_TOKENS.length, 6);
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const headers: Record<string, string> = {};
    const token = nextToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    try {
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(120_000),
      });
      if (res.status === 429 || res.status === 402) {
        let retryAfter = 20 + attempt * 10;
        try {
          const errJson = (await res.json()) as { error?: { message?: string } };
          const m = errJson?.error?.message?.match(/Retry after (\d+)s/);
          if (m) retryAfter = Number(m[1]) + 2;
        } catch {
          // ignore
        }
        console.warn(
          `[image] rate-limited (${res.status}), retry after ${retryAfter}s (attempt ${attempt + 1}/${maxAttempts})...`,
        );
        await new Promise((r) => setTimeout(r, retryAfter * 1000));
        continue;
      }
      if (!res.ok) throw new Error(`Pollinations HTTP ${res.status}`);
      const contentType = res.headers.get('content-type') ?? '';
      const buf = Buffer.from(await res.arrayBuffer());
      const sniffed = sniffImageType(buf);
      // Không tin Content-Type: xác thực bằng magic bytes + dung lượng thực.
      if (!sniffed || buf.length < 1000) {
        throw new Error(
          `Invalid image response (ct=${contentType}, sniff=${sniffed ?? 'none'}, ${buf.length} bytes)`,
        );
      }
      return buf;
    } catch (err) {
      lastErr = err;
      console.warn(`[image] attempt ${attempt + 1} failed: ${err}`);
    }
  }
  throw lastErr ?? new Error('Pollinations image generation failed');
}

export function runFfmpeg(args: string[], timeoutMs = 300_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(getFfmpegBin(), args, { windowsHide: true });
    let stderr = '';
    proc.stderr.on('data', (d) => (stderr += d.toString()));
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error(`FFmpeg timeout after ${timeoutMs}ms`));
    }, timeoutMs);
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exit ${code}: ${stderr.slice(-500)}`));
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

export function runFfprobe(args: string[], timeoutMs = 60_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(getFfprobeBin(), args, { windowsHide: true });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (d) => (stdout += d.toString()));
    proc.stderr.on('data', (d) => (stderr += d.toString()));
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error(`FFprobe timeout after ${timeoutMs}ms`));
    }, timeoutMs);
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(`FFprobe exit ${code}: ${stderr.slice(-500)}`));
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

export async function probeVideo(videoPath: string): Promise<{
  duration: number;
  width: number;
  height: number;
}> {
  const out = await runFfprobe([
    '-v',
    'error',
    '-show_entries',
    'format=duration:stream=width,height',
    '-of',
    'json',
    videoPath,
  ]);
  const parsed = JSON.parse(out) as {
    format?: { duration?: string };
    streams?: { width?: number; height?: number }[];
  };
  const stream = parsed.streams?.find((s) => s.width && s.height) ?? parsed.streams?.[0];
  return {
    duration: Number(parsed.format?.duration ?? 0),
    width: stream?.width ?? 1280,
    height: stream?.height ?? 720,
  };
}

export async function addWatermark(inputPath: string, text = 'AMA'): Promise<void> {
  const tmp = inputPath + '.wm.jpg';
  // drawtext luôn cần fontfile trên Windows; nếu không có sẽ fail và ảnh
  // mất watermark (trước đây bị nuốt lỗi im lặng). Ưu tiên font hệ thống.
  const candidates = [
    process.env['WATERMARK_FONT'],
    'C:/Windows/Fonts/arial.ttf',
    'C:/Windows/Fonts/segoeui.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  ].filter(Boolean) as string[];
  const font = candidates.find((f) => {
    try {
      return fs.existsSync(f);
    } catch {
      return false;
    }
  });
  if (!font) {
    throw new Error('Không tìm thấy font để watermark (đặt biến WATERMARK_FONT)');
  }
  await runFfmpeg([
    '-y',
    '-i',
    inputPath,
    '-vf',
    `drawtext=fontfile='${font.replace(/\\/g, '/').replace(/:/g, '\\:')}':text='${text}':fontcolor=white@0.25:fontsize=h/30:x=w-tw-10:y=10`,
    '-frames:v',
    '1',
    '-update',
    '1',
    '-q:v',
    '2',
    tmp,
  ]);
  fs.renameSync(tmp, inputPath);
}

/** Nhận diện định dạng ảnh thật từ magic bytes (không tin Content-Type). */
export function sniffImageType(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png';
  }
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  if (buf.subarray(0, 3).toString('ascii') === 'GIF') return 'image/gif';
  return null;
}
