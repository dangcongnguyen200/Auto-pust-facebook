import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bull";
import { PrismaModule } from "../../prisma.module";
import { QualityController } from "./quality.controller";
import { QualityService } from "./quality.service";
@Module({
  imports: [PrismaModule, BullModule.registerQueue({ name: "quality.check" })],
  controllers: [QualityController],
  providers: [QualityService],
  exports: [QualityService],
})
export class QualityModule {}
