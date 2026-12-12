import { Module } from '@nestjs/common';
import { ImageController } from './image.controller';
import { ImageService } from './image.service';
import { PrismaModule } from '../../prisma.module';
import { StorageModule } from '../storage/storage.module';
import { MediaProcessingModule } from '../media-processing/media-processing.module';
import { BullModule } from '@nestjs/bull';

@Module({
  imports: [
    PrismaModule,
    StorageModule,
    MediaProcessingModule,
    BullModule.registerQueue({
      name: 'image.generate',
    }),
  ],
  controllers: [ImageController],
  providers: [ImageService],
  exports: [ImageService],
})
export class ImageModule {}
