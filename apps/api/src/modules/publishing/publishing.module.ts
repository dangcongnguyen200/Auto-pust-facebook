import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bull";
import { PrismaModule } from "../../prisma.module";
import { PublishingController } from "./publishing.controller";
import { PublishingService } from "./publishing.service";
@Module({
  imports: [
    PrismaModule,
    BullModule.registerQueue({ name: "publishing.publish" }),
  ],
  controllers: [PublishingController],
  providers: [PublishingService],
  exports: [PublishingService],
})
export class PublishingModule {}
