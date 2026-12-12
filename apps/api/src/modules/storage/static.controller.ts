import { Controller, Get, Req, Res, NotFoundException } from "@nestjs/common";
import type { Request, Response } from "express";
import { Inject } from "@nestjs/common";
import { StorageProvider } from "./storage.interface";
import { resolveStorageRoot } from "@ama/shared";
import * as path from "path";
import * as fs from "fs";

const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".bmp": "image/bmp",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".pdf": "application/pdf",
};

/** Phục vụ file từ local storage: GET /static/<storagePath> */
@Controller("static")
export class StaticController {
  constructor(
    @Inject("StorageProvider") private readonly storage: StorageProvider,
  ) {}

  @Get("*")
  async serve(@Req() req: Request, @Res() res: Response) {
    // req.params['0'] là wildcard path trong NestJS
    const wildcard = (
      req as unknown as { params: Record<string, string | string[]> }
    ).params;
    const raw = wildcard["0"];
    const relPath = Array.isArray(raw) ? raw.join("/") : (raw ?? "");
    // Chặn path traversal
    const normalized = path
      .normalize(relPath)
      .replace(/^(\.[.][/\\])+/, "")
      .replace(/^[/\\]+/, "");
    if (normalized.split(/[/\\]/).includes("..")) {
      throw new NotFoundException("File không tồn tại");
    }

    const absolute = path.resolve(resolveStorageRoot(), normalized);

    if (!(await this.storage.exists(normalized))) {
      throw new NotFoundException("File không tồn tại");
    }

    const ext = path.extname(absolute).toLowerCase();
    const mime = MIME[ext] ?? "application/octet-stream";
    const stat = await fs.promises.stat(absolute);

    res.setHeader("Content-Type", mime);
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.setHeader("Accept-Ranges", "bytes");

    // Range request (seek video trong <video>) — bắt buộc để player hoạt động.
    const range = req.headers.range;
    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      if (match) {
        const start = match[1] ? Number(match[1]) : 0;
        const end = match[2] ? Number(match[2]) : stat.size - 1;
        if (
          Number.isFinite(start) &&
          Number.isFinite(end) &&
          start <= end &&
          start < stat.size
        ) {
          const chunkSize = end - start + 1;
          res.status(206);
          res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
          res.setHeader("Content-Length", String(chunkSize));
          fs.createReadStream(absolute, { start, end }).pipe(res);
          return;
        }
      }
    }

    res.setHeader("Content-Length", String(stat.size));
    fs.createReadStream(absolute).pipe(res);
  }
}
