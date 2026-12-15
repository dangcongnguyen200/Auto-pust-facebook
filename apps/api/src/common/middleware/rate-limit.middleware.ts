import {
  Injectable,
  NestMiddleware,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Request, Response, NextFunction } from "express";
import IORedis from "ioredis";

const logger = new Logger("RateLimitMiddleware");

/**
 * Redis-backed rate limiter.
 * - Key: rl:${ip}:${route}
 * - INCR + EXPIRE 60s per key
 * - Nếu count > limit → throw HttpException 429 với Retry-After header.
 */
@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private redis: IORedis | null = null;

  private getRedis(): IORedis {
    if (!this.redis) {
      const url = process.env["REDIS_URL"] ?? "redis://localhost:6379";
      this.redis = new IORedis(url, {
        maxRetriesPerRequest: null,
        lazyConnect: true,
      });
    }
    return this.redis;
  }

  async use(req: Request, res: Response, next: NextFunction) {
    const ip = req.ip ?? req.socket?.remoteAddress ?? "unknown";
    const route = `${req.method}:${req.route?.path ?? req.path}`;
    const key = `rl:${ip}:${route}`;

    // Default limits per route group
    let limit = 100;
    if (req.path.startsWith("/auth/login")) limit = 5;
    else if (req.path.startsWith("/auth/register")) limit = 3;
    else if (req.path.startsWith("/auth/refresh")) limit = 10;

    try {
      const redis = this.getRedis();
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, 60);
      }

      if (count > limit) {
        const ttl = await redis.ttl(key);
        logger.warn(`⛔ Rate limit exceeded: ${key} (${count}/${limit})`);
        res.setHeader("Retry-After", ttl > 0 ? ttl : 60);
        throw new HttpException(
          "Quá nhiều yêu cầu. Vui lòng thử lại sau một phút.",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (err) {
      if (err instanceof HttpException) throw err;
      // Nếu Redis lỗi, fail-open (cho phép request qua)
      logger.warn(`Rate limiter Redis error: ${err}`, err.stack);
    }

    next();
  }
}