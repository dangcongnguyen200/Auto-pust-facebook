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
import { ExternalWebsiteService } from './external-website.service';
import { ExternalWebsite, WebsiteSyncResult } from './external-website.interface';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('external-websites')
@UseGuards(JwtAuthGuard)
@ApiTags('External Websites')
export class ExternalWebsiteController {
  constructor(private readonly service: ExternalWebsiteService) {}

  @Post()
  @ApiOperation({ summary: 'Add external website for monitoring' })
  @ApiResponse({ status: 201, description: 'Website added successfully' })
  @HttpCode(HttpStatus.CREATED)
  async addWebsite(
    @Body() body: { url: string; organizationId?: string },
    @CurrentUser() user: ReqUser,
  ): Promise<ExternalWebsite> {
    const organizationId = body.organizationId || user.userId;
    const existing = await this.service.findByUrl(body.url, organizationId);
    if (existing) {
      return existing;
    }
    return this.service.create({
      url: body.url,
      organizationId,
    });
  }

  @Get()
  @ApiOperation({ summary: 'Get all external websites for organization' })
  @ApiQuery({ name: 'organizationId', description: 'Organization ID', required: false })
  async getWebsites(
    @Query('organizationId') organizationId?: string,
  ): Promise<ExternalWebsite[]> {
    return this.service.findAllByOrganization(organizationId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get external website by ID' })
  @ApiResponse({ status: 200, description: 'Website details' })
  async getWebsite(@Param('id') id: string, @CurrentUser() user: ReqUser): Promise<ExternalWebsite> {
    const byUrl = await this.service.findByUrl(id, user.userId);
    if (byUrl) return byUrl;
    const found = await this.service.findByIdAndOrg(id, user.userId);
    if (!found) {
      throw new Error('External website not found');
    }
    return found;
  }

  @Post(':id/sync')
  @ApiOperation({ summary: 'Sync website content' })
  @ApiResponse({ status: 200, description: 'Sync result' })
  @HttpCode(HttpStatus.OK)
  async syncWebsite(
    @Param('id') id: string,
    @CurrentUser() user: ReqUser,
    @Query('force') force = false,
  ): Promise<WebsiteSyncResult> {
    return this.service.syncWebsite(id);
  }

  @Post('check/:url')
  @ApiOperation({ summary: 'Quick website check' })
  @ApiResponse({ status: 200, description: 'Website check result' })
  @HttpCode(HttpStatus.OK)
  async checkWebsite(
    @Param('url') url: string,
    @CurrentUser() user: ReqUser,
  ): Promise<ExternalWebsite> {
    let fullUrl = url;
    if (!fullUrl.startsWith('http://') && !fullUrl.startsWith('https://')) {
      fullUrl = `https://${fullUrl}`;
    }
    const existing = await this.service.findByUrl(fullUrl, user.userId);
    if (existing) return existing;
    const created = await this.service.create({
      url: fullUrl,
      organizationId: user.userId,
    });
    return created as ExternalWebsite;
  }
}