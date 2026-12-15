import { Injectable, NestMiddleware, ExecutionContext } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly rateLimit = require('express-rate-limit');

  constructor(
    private readonly serviceName: string,
    private readonly defaultLimit: number = 100,
    private readonly defaultWindowMs: number = 60000,
  ) {}

  use(req: Request, res: Response, next: NextFunction) {
    // Skip rate limit for health check and static routes
    if (req.path === '/health' || req.path.startsWith('/static/')) {
      return next();
    }

    const limiter = this.rateLimit({
      windowMs: this.defaultWindowMs,
      max: this.defaultLimit,
      message: {
        status: 429,
        error: 'Too Many Requests',
        message: `Quá nhiều request từ IP ${req.ip}. Vui lòng thử lại sau.`,
      },
      standardHeaders: true,
      legacyHeaders: false,
    });

    limiter(req, res, next);
  }
}