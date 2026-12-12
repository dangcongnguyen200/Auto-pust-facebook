import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bull";
import { PrismaModule } from "../../prisma.module";
import { ConverterController } from "./converter.controller";
import { ConverterService } from "./converter.service";
import { ConverterRepository } from "./converter.repository";

@Module({
  imports: [PrismaModule, BullModule.registerQueue({ name: "video.toImage" })],
  controllers: [ConverterController],
  providers: [ConverterService, ConverterRepository],
  exports: [ConverterService],
})
export class ConverterModule {}
