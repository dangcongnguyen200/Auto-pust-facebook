import { Controller, Get, Post, Param, Body, UseGuards } from "@nestjs/common";
import { ConverterService } from "./converter.service";
import { ExtractFramesDto, SelectFrameDto } from "./converter.dto";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller("converter")
@UseGuards(JwtAuthGuard)
export class ConverterController {
  constructor(private readonly converterService: ConverterService) {}

  @Post("extract")
  async extract(@Body() dto: ExtractFramesDto, @CurrentUser() user: ReqUser) {
    return this.converterService.extract(user.organizationId, dto);
  }

  @Get("jobs/:jobId")
  async getJob(@Param("jobId") jobId: string, @CurrentUser() user: ReqUser) {
    return this.converterService.getJob(user.organizationId, jobId);
  }

  @Post("frames/:frameId/select")
  async selectFrame(
    @Param("frameId") frameId: string,
    @Body() dto: SelectFrameDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.converterService.selectFrame(
      user.organizationId,
      frameId,
      dto.selected,
    );
  }

  @Post("jobs/:jobId/save")
  async saveFrames(
    @Param("jobId") jobId: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.converterService.saveFrames(user.organizationId, jobId);
  }
}
