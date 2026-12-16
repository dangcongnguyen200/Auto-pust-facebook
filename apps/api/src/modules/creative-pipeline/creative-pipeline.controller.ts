import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreativePipelineService } from './creative-pipeline.service';
import { WebsiteSourceService } from './website-source.service';
import { AiOrchestratorService } from './ai-orchestrator.service';
import {
  RunCreativePipelineDto,
  AutoContentDto,
  ScheduleCreativePipelineDto,
  AddWebsiteDto,
  WebsiteToPipelineDto,
  CreateClassifiedDestinationDto,
  CreateClassifiedListingDto,
  CreateFacebookGroupDestinationDto,
  CreateFacebookGroupJobDto,
  OrchestratorConfigDto,
} from './creative-pipeline.dto';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('creative-pipeline')
@UseGuards(JwtAuthGuard)
export class CreativePipelineController {
  constructor(
    private readonly service: CreativePipelineService,
    private readonly websites: WebsiteSourceService,
    private readonly orchestrator: AiOrchestratorService,
  ) {}

  /** Content Studio tự viết bài (tự chọn chủ đề nếu không nhập). */
  @Post('auto-content')
  async autoContent(@Body() dto: AutoContentDto, @CurrentUser() user: ReqUser) {
    return this.service.autoContent(user.organizationId, user.userId, dto ?? {});
  }

  /** Chạy pipeline khép kín 6 chức năng cho 1 bài. */
  @Post('run')
  async run(
    @Body() dto: RunCreativePipelineDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.run(user.organizationId, user.userId, dto ?? {});
  }

  /** Bật lịch tự động chạy pipeline theo chu kỳ. */
  @Post('schedule')
  async schedule(
    @Body() dto: ScheduleCreativePipelineDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.schedule(user.organizationId, user.userId, dto);
  }

  @Delete('schedule')
  async unschedule(
    @Query('brandId') brandId: string | undefined,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.unschedule(user.organizationId, brandId);
  }

  @Get(':contentId/status')
  async status(
    @Param('contentId') contentId: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.status(user.organizationId, contentId);
  }
  // ===== Liên kết website nguồn nội dung =====

  @Post('websites')
  async addWebsite(@Body() dto: AddWebsiteDto, @CurrentUser() user: ReqUser) {
    return this.websites.addWebsite(user.organizationId, dto);
  }

  @Get('websites')
  async listWebsites(@CurrentUser() user: ReqUser) {
    return this.websites.listWebsites(user.organizationId);
  }

  @Post('websites/:id/sync')
  async syncWebsite(
    @Param('id') id: string,
    @Body() body: { maxItems?: number },
    @CurrentUser() user: ReqUser,
  ) {
    return this.websites.syncWebsite(user.organizationId, id, body?.maxItems ?? 5);
  }

  @Post('websites/to-pipeline')
  async websiteToPipeline(
    @Body() dto: WebsiteToPipelineDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.websites.importToPipeline(user.organizationId, user.userId, dto ?? {});
  }

  // ===== Đích rao vặt/marketplace (mock kiểu Chợ Tốt) =====

  @Post('destinations/classified')
  async createClassifiedDestination(
    @Body() dto: CreateClassifiedDestinationDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.createClassifiedDestination(user.organizationId, dto);
  }

  @Post('destinations/:channelId/listing')
  async createClassifiedListing(
    @Param('channelId') channelId: string,
    @Body() dto: CreateClassifiedListingDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.createClassifiedListing(user.organizationId, channelId, dto);
  }

  @Post('destinations/listing/:jobId/approve')
  async approveClassifiedListing(
    @Param('jobId') jobId: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.approveClassifiedListing(user.organizationId, jobId);
  }

  @Post('destinations/listing/:jobId/refresh')
  async refreshClassifiedListing(
    @Param('jobId') jobId: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.refreshClassifiedListing(user.organizationId, jobId);
  }

  // ===== Facebook Group theo lịch (mock executor) =====

  @Post('destinations/facebook-group')
  async createFacebookGroupDestination(
    @Body() dto: CreateFacebookGroupDestinationDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.createFacebookGroupDestination(user.organizationId, dto);
  }

  @Post('destinations/:channelId/group-job')
  async createFacebookGroupJob(
    @Param('channelId') channelId: string,
    @Body() dto: CreateFacebookGroupJobDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.createFacebookGroupJob(user.organizationId, channelId, dto);
  }

  // ===== AI Orchestrator điều khiển hệ thống =====

  @Get('orchestrator/config')
  async orchestratorConfig(@CurrentUser() user: ReqUser) {
    return this.orchestrator.getConfig(user.organizationId);
  }

  @Post('orchestrator/config')
  async setOrchestratorConfig(
    @Body() dto: OrchestratorConfigDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.orchestrator.setConfig(user.organizationId, user.userId, dto ?? {});
  }

  @Post('orchestrator/kill-switch')
  async orchestratorKillSwitch(@CurrentUser() user: ReqUser) {
    return this.orchestrator.killSwitch(user.organizationId, user.userId);
  }

  @Post('orchestrator/run')
  async orchestratorRun(
    @Body() body: { dryRun?: boolean; goal?: string },
    @CurrentUser() user: ReqUser,
  ) {
    return this.orchestrator.runCycle(user.organizationId, user.userId, body ?? {});
  }

  @Get('orchestrator/history')
  async orchestratorHistory(@CurrentUser() user: ReqUser) {
    return this.orchestrator.history(user.organizationId);
  }

}
