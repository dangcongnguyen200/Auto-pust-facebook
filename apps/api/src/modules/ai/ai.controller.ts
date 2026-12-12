import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AiService } from './ai.service';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('status')
  async status(@CurrentUser() user: ReqUser) {
    return this.aiService.getStatus(user.organizationId);
  }

  @Post('test')
  async test(
    @Body() body: { provider?: string },
    @CurrentUser() user: ReqUser,
  ) {
    return this.aiService.testConnection(user.organizationId, body?.provider);
  }

  @Get('usage')
  async usage(
    @Query('limit') limit: string | undefined,
    @CurrentUser() user: ReqUser,
  ) {
    return this.aiService.getUsageLogs(
      user.organizationId,
      limit ? Number(limit) : 50,
    );
  }

  @Post('generate')
  async generate(
    @Body()
    body: {
      prompt: string;
      systemPrompt?: string;
      provider?: string;
      model?: string;
      temperature?: number;
      brandId?: string;
      operation?: string;
    },
    @CurrentUser() user: ReqUser,
  ) {
    return this.aiService.generateText({
      organizationId: user.organizationId,
      prompt: body.prompt,
      systemPrompt: body.systemPrompt,
      provider: body.provider,
      model: body.model,
      temperature: body.temperature,
      brandId: body.brandId,
      operation: body.operation ?? 'studio_generate',
    });
  }
}
