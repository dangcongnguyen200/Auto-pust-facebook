import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bull";
import { PrismaModule } from "../../prisma.module";
import { PublishingController } from "./publishing.controller";
import { PublishingService } from "./publishing.service";
import { PublishingDestinationService } from "./publishing-destination.service";
@Module({
  imports: [
    PrismaModule,
    BullModule.registerQueue({ name: "publishing.publish" }),
  ],
  controllers: [PublishingController],
  providers: [PublishingService, PublishingDestinationService],
  exports: [PublishingService, PublishingDestinationService],
})
export class PublishingModule {}
