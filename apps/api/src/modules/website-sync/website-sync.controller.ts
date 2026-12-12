import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { WebsiteSyncService } from './website-sync.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

interface ReqUser {
  userId: string;
  organizationId: string;
}

interface SyncWebsiteDto {
  url: string;
  force?: boolean;
}

@Controller('website-sync')
@UseGuards(JwtAuthGuard)
export class WebsiteSyncController {
  constructor(private readonly service: WebsiteSyncService) {}

  @Post()
  @ApiOperation({ summary: 'Sync website content' })
  @ApiResponse({ status: 200, description: 'Sync result' })
  @HttpCode(HttpStatus.OK)
  async syncWebsite(
    @Body() body: SyncWebsiteDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.syncWebsite(body.url, user.organizationId, body.force);
  }

  @Get('history')
  @ApiOperation({ summary: 'Get sync history' })
  @ApiQuery({ name: 'limit', description: 'Number of records', default: 20 })
  async getSyncHistory(
    @Query('limit') limit: number = 20,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.getSyncHistory(user.organizationId, limit);
  }

  @Post('check')
  @ApiOperation({ summary: 'Check website changes' })
  @ApiResponse({ status: 200, description: 'Change detection result' })
  @HttpCode(HttpStatus.OK)
  async checkChanges(
    @Body() body: { url: string },
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.detectChanges(body.url, user.organizationId);
  }
}