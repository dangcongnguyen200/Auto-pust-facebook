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
import { PublishingDestinationService } from './publishing-destination.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('publishing-destinations')
@UseGuards(JwtAuthGuard)
export class PublishingDestinationController {
  constructor(private readonly service: PublishingDestinationService) {}

  @Post()
  @ApiOperation({ summary: 'Create publishing destination' })
  @ApiResponse({ status: 201, description: 'Destination created' })
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() body: {
      name: string;
      platform: 'facebook_page' | 'facebook_profile' | 'facebook_group' | 'external_website';
      url?: string;
      config?: any;
    },
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.create({
      organizationId: user.organizationId,
      ...body,
      type: body.platform,
    });
  }

  @Get()
  @ApiOperation({ summary: 'Get all publishing destinations' })
  async getDestinations(@CurrentUser() user: ReqUser) {
    return this.service.findByPlatform('all', user.organizationId);
  }

  @Get('platform/:platform')
  @ApiOperation({ summary: 'Get destinations by platform' })
  async getByPlatform(
    @Param('platform') platform: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.findByPlatform(platform, user.organizationId);
  }

  @Post(':id/test')
  @ApiOperation({ summary: 'Test destination connection' })
  @HttpCode(HttpStatus.OK)
  async testConnection(
    @Param('id') id: string,
    @CurrentUser() user: ReqUser,
  ) {
    const destination = await this.service.findById(id);
    if (!destination) {
      return { success: false, error: 'Destination not found' };
    }
    // Placeholder for connection test
    return { success: true, message: 'Connection test placeholder' };
  }

  @Post(':id/publish')
  @ApiOperation({ summary: 'Publish content to destination' })
  @HttpCode(HttpStatus.OK)
  async publishContent(
    @Param('id') id: string,
    @Body() body: { content: string; title: string },
    @CurrentUser() user: ReqUser,
  ) {
    const destination = await this.service.findById(id);
    if (!destination) {
      return { success: false, error: 'Destination not found' };
    }

    // Placeholder for publishing logic
    return {
      success: true,
      publishedAt: new Date(),
      message: 'Publish placeholder - actual implementation needed',
    };
  }
}