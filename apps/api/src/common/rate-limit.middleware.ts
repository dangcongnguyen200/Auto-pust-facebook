import {
  Injectable,
  NestMiddleware,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Request, Response, NextFunction } from "express";

/**
 * Simple in-memory rate limiter (thяаve external deps).
 * - Mặc định: 120 request / phút / IP.
 * - Nhóm nhạy cảm (/auth/*): 60 request / phút / IP (trước đây 20).
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RateLimitMiddleware.name);

  use(req: Request, res: Response, next: NextFunction) {
    // Health-check polling (footer trạng thái) và file tĩnh không tính vào
    // giới hạn, nếu không hệ thống tự gây nghẽn (self-DoS) khi dùng bình thường.
    if (
      req.path.startsWith("/health") ||
      req.path.startsWith("/static") ||
      req.path === "/auth/me"
    ) {
      return next();
    }
    const isAuth = req.path.startsWith("/auth");
    const max = isAuth ? 60 : 600;
    const windowMs = 60_000;
    // Sau Next.js proxy mọi request tới từ 127.0.0.1 → phải dùng IP client
    // từ x-forwarded-for, nếu không TẤT CẢ người dùng chung 1 bucket.
    const xff = (req.headers["x-forwarded-for"] as string | undefined)
      ?.split(",")[0]
      .trim();
    const ip = xff || req.ip || req.socket?.remoteAddress || "unknown";
    const key = `${isAuth ? "auth" : "api"}:${ip}`;
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count++;

    if (bucket.count > max) {
      this.logger.warn(`⛔ Rate limit exceeded: ${key} (${bucket.count}/${max})`);
      res.setHeader("Retry-After", Math.ceil((bucket.resetAt - now) / 1000));
      throw new HttpException(
        "Quá nhiều yêu cầu. Vui lòng thử lại sau một phút.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    // Dọn bucket cũ định kỳ
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
    }
    next();
  }
}
