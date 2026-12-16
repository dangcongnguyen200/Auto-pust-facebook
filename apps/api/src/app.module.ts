import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { CsrfMiddleware } from './common/middleware/csrf.middleware';
import { BullModule } from '@nestjs/bull';
import { AppController } from './app.controller';
import { PrismaModule } from './prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { AiModule } from './modules/ai/ai.module';
import { ContentModule } from './modules/content/content.module';
import { ImageModule } from './modules/image/image.module';
import { VideoModule } from './modules/video/video.module';
import { PublishingModule } from './modules/publishing/publishing.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { QualityModule } from './modules/quality/quality.module';
import { MediaLibraryModule } from './modules/media-library/media-library.module';
import { ConverterModule } from './modules/converter/converter.module';
import { SettingsModule } from './modules/settings/settings.module';
import { TeamModule } from './modules/team/team.module';
import { NotificationModule } from './modules/notification/notification.module';
import { ApiKeyPoolModule } from './modules/api-key-pool/api-key-pool.module';
import { AuditModule } from './modules/audit/audit.module';
import { BrandModule } from './modules/brand/brand.module';
import { CampaignModule } from './modules/campaign/campaign.module';
import { AutomationModule } from './modules/automation/automation.module';
import { StorageModule } from './modules/storage/storage.module';
import { CreativePipelineModule } from './modules/creative-pipeline/creative-pipeline.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async () => ({
        throttlers: [{ ttl: 60_000, limit: 100 }],
      }),
      inject: [ConfigService],
    }),
    BullModule.forRoot({
      url: (process.env as { REDIS_URL?: string })['REDIS_URL'] ?? 'redis://localhost:6379',
    }),
    BullModule.registerQueue(
      { name: 'content.generate' },
      { name: 'image.generate' },
      { name: 'video.generate' },
      { name: 'video.fromImages' },
      { name: 'video.toImage' },
      { name: 'publishing.publish' },
      { name: 'quality.check' },
      { name: 'creative.pipeline' },
    ),
    // Storage global: đăng ký StaticController (GET /static/*) cho toàn app
    StorageModule,
    PrismaModule,
    AuditModule,
    AuthModule,
    AiModule,
    ContentModule,
    ImageModule,
    VideoModule,
    PublishingModule,
    AnalyticsModule,
    QualityModule,
    MediaLibraryModule,
    ConverterModule,
    SettingsModule,
    TeamModule,
    NotificationModule,
    ApiKeyPoolModule,
    BrandModule,
    CampaignModule,
    AutomationModule,
    CreativePipelineModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: 'CSRF_MIDDLEWARE',
      useClass: CsrfMiddleware,
    },
  ],
})
export class AppModule {}
