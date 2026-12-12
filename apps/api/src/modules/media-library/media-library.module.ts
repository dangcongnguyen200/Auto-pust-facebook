import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma.module';
import { StorageModule } from '../storage/storage.module';
import { MediaProcessingModule } from '../media-processing/media-processing.module';
import { MediaLibraryController } from './media-library.controller';
import { MediaLibraryService } from './media-library.service';

@Module({
  imports: [PrismaModule, StorageModule, MediaProcessingModule],
  controllers: [MediaLibraryController],
  providers: [MediaLibraryService],
  exports: [MediaLibraryService],
})
export class MediaLibraryModule {}
