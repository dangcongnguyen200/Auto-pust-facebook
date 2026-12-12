import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles, CurrentUser } from '../auth/roles.decorator';
import { ApiKeyPoolService } from './api-key-pool.service';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('api-keys')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ApiKeyPoolController {
  constructor(private readonly pool: ApiKeyPoolService) {}

  @Get()
  async list(@CurrentUser() user: ReqUser) {
    return this.pool.list(user.organizationId);
  }

  @Post()
  @Roles('OWNER', 'ADMIN')
  async create(
    @Body()
    body: {
      provider: string;
      keyValue: string;
      label?: string;
      model?: string;
      baseUrl?: string;
      priority?: number;
      note?: string;
    },
    @CurrentUser() user: ReqUser,
  ) {
    return this.pool.create(user.organizationId, body);
  }

  @Patch(':id')
  @Roles('OWNER', 'ADMIN')
  async update(
    @Param('id') id: string,
    @Body()
    body: {
      label?: string;
      model?: string;
      baseUrl?: string;
      status?: string;
      priority?: number;
      note?: string;
      keyValue?: string;
    },
    @CurrentUser() user: ReqUser,
  ) {
    return this.pool.update(user.organizationId, id, body);
  }

  @Post(':id/test')
  @Roles('OWNER', 'ADMIN')
  async test(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.pool.testKey(user.organizationId, id);
  }

  @Delete(':id')
  @Roles('OWNER', 'ADMIN')
  async remove(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.pool.remove(user.organizationId, id);
  }
}
