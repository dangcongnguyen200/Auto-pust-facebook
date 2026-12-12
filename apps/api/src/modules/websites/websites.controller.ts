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
  UploadedFile,
  UseInterceptors,
  Delete,
  Put,
} from '@nestjs/common';
import { WebsiteManagerService } from './websites.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('websites')
@UseGuards(JwtAuthGuard)
export class WebsitesController {
  constructor(private readonly service: WebsiteManagerService) {}

  @Post()
  @ApiOperation({ summary: 'Add single website' })
  @ApiResponse({ status: 201, description: 'Website added' })
  @HttpCode(HttpStatus.CREATED)
  async addWebsite(
    @Body() body: { url: string; name: string | null },
    @CurrentUser() user: ReqUser,
  ) {
    const url: string = body.url ?? '';
    const name: string | null = body.name ?? null;
    return this.service.addWebsite(url, name, user.organizationId);
  }

  @Post('multiple')
  @ApiOperation({ summary: 'Add multiple websites from CSV' })
  @ApiResponse({ status: 201, description: 'Websites added' })
  @HttpCode(HttpStatus.CREATED)
  async addMultipleWebsites(
    @Body() body: { urls: string[]; name?: string },
    @CurrentUser() user: ReqUser,
  ) {
    const name: string | null = body.name ?? null;
    return this.service.addMultipleWebsites(body.urls, name, user.organizationId);
  }

  @Post('import-csv')
  @ApiOperation({ summary: 'Import websites from CSV' })
  @ApiResponse({ status: 201, description: 'Websites imported' })
  @HttpCode(HttpStatus.CREATED)
  async importWebsitesCsv(
    @Body() body: { csvContent: string; name?: string },
    @CurrentUser() user: ReqUser,
  ) {
    const name: string | null = body.name ?? null;
    return this.service.importWebsitesCsv(body.csvContent, name, user.organizationId);
  }

  @Get()
  @ApiOperation({ summary: 'Get all websites' })
  async getWebsites(@CurrentUser() user: ReqUser) {
    return this.service.getWebsites(user.organizationId);
  }

  @Get('platform/:platform')
  @ApiOperation({ summary: 'Get websites by platform' })
  async getByPlatform(
    @Param('platform') platform: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.getByPlatform(platform, user.organizationId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get website details' })
  async getWebsite(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.service.getWebsite(id, user.organizationId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove website' })
  @HttpCode(HttpStatus.OK)
  async removeWebsite(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.service.removeWebsite(id, user.organizationId);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update website' })
  async updateWebsite(
    @Param('id') id: string,
    @Body() body: { name?: string; status?: string },
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.updateWebsite(id, user.organizationId, body);
  }
}