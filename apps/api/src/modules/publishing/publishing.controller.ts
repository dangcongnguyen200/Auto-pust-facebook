import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
} from "@nestjs/common";
import { PublishingService } from "./publishing.service";
import { PublishingDestinationService } from "./publishing-destination.service";
import { CreateChannelDto, CreateJobDto, ListJobsDto } from "./publishing.dto";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller("publishing")
@UseGuards(JwtAuthGuard)
export class PublishingController {
  constructor(
    private readonly publishingService: PublishingService,
    private readonly destinationService: PublishingDestinationService,
  ) {}

  @Get("channels")
  async getChannels(@CurrentUser() user: ReqUser) {
    return this.publishingService.getChannels(user.organizationId);
  }

  @Post("channels")
  async createChannel(
    @Body() dto: CreateChannelDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.publishingService.createChannel(user.organizationId, dto);
  }

  @Post("channels/:id")
  async updateChannel(
    @Param("id") id: string,
    @Body() body: { name?: string; config?: Record<string, unknown> },
    @CurrentUser() user: ReqUser,
  ) {
    return this.publishingService.updateChannel(user.organizationId, id, body);
  }

  @Delete("channels/:id")
  async deleteChannel(@Param("id") id: string, @CurrentUser() user: ReqUser) {
    return this.publishingService.deleteChannel(user.organizationId, id);
  }

  @Post("channels/:id/test")
  async testChannel(@Param("id") id: string, @CurrentUser() user: ReqUser) {
    return this.publishingService.testChannel(user.organizationId, id);
  }

  @Post("channels/:id/verify")
  async verifyChannel(
    @Param("id") id: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.destinationService.verifyChannel(id, user.organizationId);
  }

  @Get("jobs")
  async getJobs(
    @Query() query: Record<string, string>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.publishingService.getJobs(user.organizationId, {
      page: query["page"] ? Number(query["page"]) : undefined,
      limit: query["limit"] ? Number(query["limit"]) : undefined,
      status: query["status"],
    });
  }

  @Get("jobs/:id")
  async getJob(@Param("id") id: string, @CurrentUser() user: ReqUser) {
    return this.publishingService.getJob(user.organizationId, id);
  }

  @Post("jobs")
  async createJob(@Body() dto: CreateJobDto, @CurrentUser() user: ReqUser) {
    return this.publishingService.createJob(user.organizationId, dto);
  }

  @Post("jobs/bulk")
  async createBulkJobs(
    @Body()
    body: {
      contentIds: string[];
      channelIds: string[];
      scheduledAt?: string;
      publishNow?: boolean;
      intervalMinutes?: number;
    },
    @CurrentUser() user: ReqUser,
  ) {
    return this.publishingService.createBulkJobs(user.organizationId, body);
  }

  @Patch("jobs/:id")
  async rescheduleJob(
    @Param("id") id: string,
    @Body() body: { scheduledAt?: string | null },
    @CurrentUser() user: ReqUser,
  ) {
    return this.publishingService.rescheduleJob(
      user.organizationId,
      id,
      body.scheduledAt ?? null,
    );
  }

  @Post("jobs/:id/publish")
  async publishJob(@Param("id") id: string, @CurrentUser() user: ReqUser) {
    return this.publishingService.publishJob(user.organizationId, id);
  }

  @Post("jobs/:id/retry")
  async retryJob(@Param("id") id: string, @CurrentUser() user: ReqUser) {
    return this.publishingService.retryJob(user.organizationId, id);
  }

  @Post("jobs/:id/cancel")
  async cancelJob(@Param("id") id: string, @CurrentUser() user: ReqUser) {
    return this.publishingService.cancelJob(user.organizationId, id);
  }
}
