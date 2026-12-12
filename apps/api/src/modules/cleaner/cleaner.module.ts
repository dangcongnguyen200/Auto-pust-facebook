import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma.module';
import { CleanerController } from './cleaner.controller';
import { CleanerService } from './cleaner.service';
@Module({
  imports: [PrismaModule],
  controllers: [CleanerController],
  providers: [CleanerService],
  exports: [CleanerService],
})
export class CleanerModule {}
