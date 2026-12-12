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
import { AutomationService } from './automation.service';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('automation')
@UseGuards(JwtAuthGuard)
export class AutomationController {
  constructor(private readonly automationService: AutomationService) {}

  @Get('rules')
  async listRules(@CurrentUser() user: ReqUser) {
    return this.automationService.listRules(user.organizationId);
  }

  @Post('rules')
  async createRule(@Body() body: any, @CurrentUser() user: ReqUser) {
    return this.automationService.createRule(
      user.organizationId,
      user.userId,
      body,
    );
  }

  @Patch('rules/:id/toggle')
  async toggleRule(
    @Param('id') id: string,
    @Body() body: { enabled: boolean },
    @CurrentUser() user: ReqUser,
  ) {
    return this.automationService.toggleRule(
      user.organizationId,
      id,
      Boolean(body.enabled),
    );
  }

  @Post('rules/:id/run')
  async runRule(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.automationService.runRule(
      user.organizationId,
      user.userId,
      id,
      body,
    );
  }

  @Delete('rules/:id')
  async deleteRule(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.automationService.deleteRule(user.organizationId, id);
  }

  @Get('executions')
  async listExecutions(
    @Query('limit') limit: string | undefined,
    @CurrentUser() user: ReqUser,
  ) {
    return this.automationService.listExecutions(
      user.organizationId,
      limit ? Number(limit) : 30,
    );
  }
}
