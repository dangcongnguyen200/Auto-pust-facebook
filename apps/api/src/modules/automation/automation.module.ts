import { Module } from '@nestjs/common';
import { AutomationController } from './automation.controller';
import { AutomationService } from './automation.service';
import { ContentModule } from '../content/content.module';
import { ImageModule } from '../image/image.module';
import { QualityModule } from '../quality/quality.module';

@Module({
  imports: [ContentModule, ImageModule, QualityModule],
  controllers: [AutomationController],
  providers: [AutomationService],
  exports: [AutomationService],
})
export class AutomationModule {}
