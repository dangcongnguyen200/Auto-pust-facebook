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
import { PrismaService } from '../../prisma.service';
import { ContentImportService } from './content-import.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('content-import')
@UseGuards(JwtAuthGuard)
export class ContentImportController {
  constructor(
    private readonly service: ContentImportService,
    private readonly prisma: PrismaService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Import content from website' })
  @ApiResponse({ status: 200, description: 'Import result' })
  @HttpCode(HttpStatus.OK)
  async importContent(
    @Body() body: { url: string; options?: { force?: boolean } },
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.importContent(
      body.url,
      user.organizationId,
      body.options,
    );
  }

  @Get('history')
  @ApiOperation({ summary: 'Get import history' })
  @ApiQuery({ name: 'limit', description: 'Number of records', default: 20 })
  async getImportHistory(
    @Query('limit') limit: number = 20,
    @CurrentUser() user: ReqUser,
  ) {
    return this.prisma.externalContent.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  @Post('check/:url')
  @ApiOperation({ summary: 'Check website and import content' })
  @ApiResponse({ status: 200, description: 'Import result' })
  @HttpCode(HttpStatus.OK)
  async checkAndImport(
    @Param('url') url: string,
    @CurrentUser() user: ReqUser,
    @Body() body: { options?: { force?: boolean } },
  ) {
    return this.service.importContent(url, user.organizationId, body.options);
  }
}