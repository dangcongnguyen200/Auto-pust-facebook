import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuditService } from './audit.service';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('audit')
@UseGuards(JwtAuthGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  async list(
    @Query() query: Record<string, string>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.auditService.list(user.organizationId, {
      page: query['page'] ? Number(query['page']) : undefined,
      limit: query['limit'] ? Number(query['limit']) : undefined,
      action: query['action'],
      search: query['search'],
    });
  }
}
