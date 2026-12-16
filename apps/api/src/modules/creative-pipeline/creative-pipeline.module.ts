import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { PrismaModule } from '../../prisma.module';
import { CreativePipelineController } from './creative-pipeline.controller';
import { CreativePipelineService } from './creative-pipeline.service';
import { WebsiteSourceService } from './website-source.service';
import { AiOrchestratorService } from './ai-orchestrator.service';

@Module({
  imports: [
    PrismaModule,
    BullModule.registerQueue(
      { name: 'creative.pipeline' },
      { name: 'content.generate' },
      { name: 'publishing.publish' },
    ),
  ],
  controllers: [CreativePipelineController],
  providers: [CreativePipelineService, WebsiteSourceService, AiOrchestratorService],
  exports: [CreativePipelineService, WebsiteSourceService, AiOrchestratorService],
})
export class CreativePipelineModule {}
