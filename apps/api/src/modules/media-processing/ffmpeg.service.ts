import { Injectable } from '@nestjs/common';
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class FFmpegService {
  private get ffmpegPath() {
    return process.env['FFMPEG_PATH'] || 'ffmpeg';
  }

  private get ffprobePath() {
    return process.env['FFPROBE_PATH'] || 'ffprobe';
  }

  run(bin: string, args: string[], timeoutMs = 180_000): Promise<string> {
    return new Promise((resolve, reject) => {
      const proc = spawn(bin, args, { windowsHide: true });
      let stdout = '';
      let stderr = '';
      proc.stdout.on('data', (d) => (stdout += d.toString()));
      proc.stderr.on('data', (d) => (stderr += d.toString()));
      const timer = setTimeout(() => {
        proc.kill('SIGKILL');
        reject(new Error(`Process timeout after ${timeoutMs}ms`));
      }, timeoutMs);
      proc.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve(stdout);
        else reject(new Error(`FFmpeg/FFprobe exit ${code}: ${stderr.slice(-500)}`));
      });
      proc.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  async extractThumbnail(
    videoPath: string,
    outputPath: string,
    time = 0.5,
  ): Promise<void> {
    if (!fs.existsSync(videoPath)) {
      throw new Error(`Video not found: ${videoPath}`);
    }
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    await this.run(this.ffmpegPath, [
      '-y',
      '-ss',
      String(time),
      '-i',
      videoPath,
      '-vframes',
      '1',
      '-q:v',
      '2',
      outputPath,
    ]);
  }

  async transformImage(
    inputPath: string,
    outputPath: string,
    opts: {
      width?: number;
      height?: number;
      format?: 'jpg' | 'png' | 'webp';
      quality?: number;
      watermarkText?: string;
    },
  ): Promise<{ width: number; height: number; fileSize: number }> {
    if (!fs.existsSync(inputPath)) {
      throw new Error(`Image not found: ${inputPath}`);
    }
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });

    const filters: string[] = [];
    if (opts.width && opts.height) {
      filters.push(
        `scale=${opts.width}:${opts.height}:force_original_aspect_ratio=decrease,pad=${opts.width}:${opts.height}:(ow-iw)/2:(oh-ih)/2`,
      );
    } else if (opts.width) {
      filters.push(`scale=${opts.width}:-2`);
    } else if (opts.height) {
      filters.push(`scale=-2:${opts.height}`);
    }

    if (opts.watermarkText && opts.watermarkText.trim()) {
      const safeText = opts.watermarkText.replace(/[:'\\]/g, '');
      filters.push(
        `drawtext=text='${safeText}':fontcolor=white@0.4:fontsize=h/24:x=w-tw-16:y=h-th-16`,
      );
    }

    const args = ['-y', '-i', inputPath];
    if (filters.length > 0) {
      args.push('-vf', filters.join(','));
    }
    const q = Math.min(Math.max(opts.quality ?? 85, 10), 100);
    if (opts.format === 'jpg') {
      const qscale = Math.max(2, Math.round(((100 - q) / 100) * 28) + 2);
      args.push('-q:v', String(qscale));
    } else if (opts.format === 'webp') {
      args.push('-quality', String(q));
    }
    args.push(outputPath);

    await this.run(this.ffmpegPath, args);
    const stat = fs.statSync(outputPath);
    const meta = await this.getImageDimensions(outputPath);
    return { width: meta.width, height: meta.height, fileSize: stat.size };
  }

  async getImageDimensions(
    imagePath: string,
  ): Promise<{ width: number; height: number }> {
    try {
      const out = await this.run(this.ffprobePath, [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height',
        '-of',
        'json',
        imagePath,
      ]);
      const parsed = JSON.parse(out) as {
        streams?: { width?: number; height?: number }[];
      };
      const s = parsed.streams?.[0];
      return { width: s?.width ?? 1024, height: s?.height ?? 1024 };
    } catch {
      return { width: 1024, height: 1024 };
    }
  }

  async getVideoMetadata(videoPath: string): Promise<{
    duration: number;
    width: number;
    height: number;
    fps: number;
    codec: string;
    bitrate: number;
  }> {
    if (!fs.existsSync(videoPath)) {
      throw new Error(`Video not found: ${videoPath}`);
    }
    const out = await this.run(this.ffprobePath, [
      '-v',
      'error',
      '-show_entries',
      'format=duration,bit_rate:stream=width,height,codec_name,r_frame_rate',
      '-of',
      'json',
      videoPath,
    ]);
    const parsed = JSON.parse(out) as {
      format?: { duration?: string; bit_rate?: string };
      streams?: {
        width?: number;
        height?: number;
        codec_name?: string;
        r_frame_rate?: string;
      }[];
    };
    const stream = parsed.streams?.find((s) => s.width && s.height) ?? parsed.streams?.[0];
    let fps = 24;
    if (stream?.r_frame_rate && stream.r_frame_rate.includes('/')) {
      const [n, d] = stream.r_frame_rate.split('/').map(Number);
      if (d > 0) fps = Math.round(n / d);
    }
    return {
      duration: Number(parsed.format?.duration ?? 0),
      width: stream?.width ?? 1280,
      height: stream?.height ?? 720,
      fps,
      codec: stream?.codec_name ?? 'h264',
      bitrate: Number(parsed.format?.bit_rate ?? 0),
    };
  }
}
