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
 * - Nhóm nhạy cảm (/auth/*): 20 request / phút / IP.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RateLimitMiddleware.name);

  use(req: Request, res: Response, next: NextFunction) {
    const isAuth = req.path.startsWith("/auth") && !req.path.startsWith("/auth/me");
    const max = isAuth ? 20 : 120;
    const windowMs = 60_000;
    const key = `${isAuth ? "auth" : "api"}:${req.ip ?? "unknown"}`;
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
