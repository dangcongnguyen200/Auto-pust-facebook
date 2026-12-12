import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { NotificationService } from './notification.service';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  async list(
    @Query() query: Record<string, string>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.notificationService.list(user.organizationId, {
      page: query['page'] ? Number(query['page']) : undefined,
      limit: query['limit'] ? Number(query['limit']) : undefined,
      unreadOnly: query['unreadOnly'] === 'true',
    });
  }

  @Get('unread-count')
  async unreadCount(@CurrentUser() user: ReqUser) {
    return this.notificationService.unreadCount(user.organizationId);
  }

  @Post(':id/read')
  async markRead(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.notificationService.markRead(user.organizationId, id);
  }

  @Post('read-all')
  async markAllRead(@CurrentUser() user: ReqUser) {
    return this.notificationService.markAllRead(user.organizationId);
  }
}
