import { Controller, Get, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AnalyticsService } from './analytics.service';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  async overview(
    @Query() query: Record<string, string>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.analyticsService.overview(user.organizationId, {
      from: query['from'],
      to: query['to'],
    });
  }

  @Get('timeseries')
  async timeseries(
    @Query() query: Record<string, string>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.analyticsService.timeseries(user.organizationId, {
      from: query['from'],
      to: query['to'],
      metric: query['metric'],
    });
  }

  @Get('top-content')
  async topContent(
    @Query() query: Record<string, string>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.analyticsService.topContent(user.organizationId, {
      from: query['from'],
      to: query['to'],
      limit: query['limit'] ? Number(query['limit']) : undefined,
    });
  }

  @Get('by-channel')
  async byChannel(
    @Query() query: Record<string, string>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.analyticsService.byChannel(user.organizationId, {
      from: query['from'],
      to: query['to'],
    });
  }

  @Post('sync')
  async sync(@CurrentUser() user: ReqUser) {
    return this.analyticsService.syncFacebookInsights(user.organizationId);
  }

  @Get('export')
  async exportCsv(@CurrentUser() user: ReqUser, @Res() res: Response) {
    const csv = await this.analyticsService.exportCsv(user.organizationId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="ama-analytics-report.csv"',
    );
    res.send('\uFEFF' + csv);
  }
}
