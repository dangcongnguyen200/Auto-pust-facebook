import { Module } from '@nestjs/common';
import { VideoController } from './video.controller';
import { VideoService } from './video.service';
import { PrismaModule } from '../../prisma.module';
import { MediaProcessingModule } from '../media-processing/media-processing.module';
import { StorageModule } from '../storage/storage.module';
import { BullModule } from '@nestjs/bull';

@Module({
  imports: [
    PrismaModule,
    MediaProcessingModule,
    StorageModule,
    BullModule.registerQueue(
      { name: 'video.generate' },
      { name: 'video.fromImages' },
    ),
  ],
  controllers: [VideoController],
  providers: [VideoService],
  exports: [VideoService],
})
export class VideoModule {}
