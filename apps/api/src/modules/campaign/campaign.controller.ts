import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { CampaignService } from './campaign.service';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('campaigns')
@UseGuards(JwtAuthGuard)
export class CampaignController {
  constructor(private readonly campaignService: CampaignService) {}

  @Get()
  async list(
    @Query('status') status: string | undefined,
    @CurrentUser() user: ReqUser,
  ) {
    return this.campaignService.list(user.organizationId, status);
  }

  @Get(':id')
  async detail(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.campaignService.detail(user.organizationId, id);
  }

  @Post()
  async create(@Body() body: any, @CurrentUser() user: ReqUser) {
    return this.campaignService.create(user.organizationId, user.userId, body);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: ReqUser,
  ) {
    return this.campaignService.update(
      user.organizationId,
      user.userId,
      id,
      body,
    );
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.campaignService.remove(user.organizationId, user.userId, id);
  }
}
