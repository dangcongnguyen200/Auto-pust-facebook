import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
} from "@nestjs/common";
import { QualityService } from "./quality.service";
import { CreateCheckDto, RejectCheckDto, ListChecksDto } from "./quality.dto";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller("quality")
@UseGuards(JwtAuthGuard)
export class QualityController {
  constructor(private readonly qualityService: QualityService) {}

  @Get("checks")
  async getChecks(
    @Query() query: Record<string, string>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.qualityService.findAll(user.organizationId, {
      page: query["page"] ? Number(query["page"]) : undefined,
      limit: query["limit"] ? Number(query["limit"]) : undefined,
      status: query["status"],
    });
  }

  @Get("checks/:id")
  async getCheck(@Param("id") id: string, @CurrentUser() user: ReqUser) {
    return this.qualityService.findOne(user.organizationId, id);
  }

  @Get("checks/:id/issues")
  async getIssues(@Param("id") id: string, @CurrentUser() user: ReqUser) {
    return this.qualityService.getIssues(user.organizationId, id);
  }

  @Post("checks")
  async createCheck(@Body() dto: CreateCheckDto, @CurrentUser() user: ReqUser) {
    return this.qualityService.create(user.organizationId, dto);
  }

  @Post("checks/:id/approve")
  async approve(@Param("id") id: string, @CurrentUser() user: ReqUser) {
    return this.qualityService.approve(user.organizationId, id);
  }

  @Post("checks/:id/reject")
  async reject(
    @Param("id") id: string,
    @Body() dto: RejectCheckDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.qualityService.reject(user.organizationId, id, dto.reason);
  }
}
