import './env';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { CsrfMiddleware } from './common/middleware/csrf.middleware';
import cookieParser = require('cookie-parser');
import helmetModule = require('helmet');

// helmet v9 export khác nhau giữa CJS/ESM — lấy hàm bất kể kiểu bundle nào.
const helmet = ((helmetModule as unknown as { default?: unknown }).default ??
  helmetModule) as (opts?: Record<string, unknown>) => unknown;

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Cookie parser for accessing refresh token cookie
  app.use(cookieParser());

  // Helmet for security headers including CSP
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'"],
          frameSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'https:'],
        },
      },
    }) as never,
  );

  app.enableCors({
    origin: (process.env.CORS_ORIGINS || 'http://localhost:3000')
      .split(',')
      .map((s) => s.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    exposedHeaders: ['Set-Cookie'],
    maxAge: 86400,
  });

  // Apply CSRF middleware globally, exclude auth routes
  const csrf = new CsrfMiddleware();
  app.use((req: any, res: any, next: any) => {
    // Skip CSRF for auth routes
    if (
      req.path.startsWith('/auth/login') ||
      req.path.startsWith('/auth/register') ||
      req.path.startsWith('/auth/refresh')
    ) {
      return next();
    }
    // Apply CSRF check for other routes
    csrf.use(req, res, next);
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  const { RateLimitMiddleware } = await import('./common/rate-limit.middleware');
  const limiter = new RateLimitMiddleware();
  app.use((req: unknown, res: unknown, next: unknown) =>
    limiter.use(req as any, res as any, next as any),
  );

  const port = (process.env as { API_PORT?: string })['API_PORT'] ?? 3001;
  await app.listen(port);

  console.log(`🚀 API server running on http://localhost:${port}`);
}

bootstrap().catch((err) => {
  if ((err as { code?: string })?.code === 'EADDRINUSE') {
    console.error(
      `💥 Không thể khởi động API: port ${process.env['API_PORT'] ?? 3001} đang bị chiếm. ` +
        'Hãy tắt process cũ (hoặc đổi API_PORT) rồi chạy lại.',
    );
    process.exit(1);
  }
  console.error('💥 Khởi động API thất bại:', err);
  process.exit(1);
});
