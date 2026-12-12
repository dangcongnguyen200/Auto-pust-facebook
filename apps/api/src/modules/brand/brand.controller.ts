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
import { CurrentUser } from '../auth/current-user.decorator';
import { BrandService } from './brand.service';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('brands')
@UseGuards(JwtAuthGuard)
export class BrandController {
  constructor(private readonly brandService: BrandService) {}

  @Get()
  async list(@CurrentUser() user: ReqUser) {
    return this.brandService.list(user.organizationId);
  }

  @Get(':id')
  async detail(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.brandService.detail(user.organizationId, id);
  }

  @Post()
  async create(@Body() body: any, @CurrentUser() user: ReqUser) {
    return this.brandService.create(user.organizationId, user.userId, body);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: ReqUser,
  ) {
    return this.brandService.update(user.organizationId, user.userId, id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.brandService.remove(user.organizationId, user.userId, id);
  }
}
