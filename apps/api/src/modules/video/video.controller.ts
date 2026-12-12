import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { VideoService } from './video.service';
import { GenerateVideoDto, ImageToVideoDto } from './video.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('video')
@UseGuards(JwtAuthGuard)
export class VideoController {
  constructor(private readonly videoService: VideoService) {}

  @Get()
  async findAll(
    @Query() query: Record<string, string>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.videoService.findAll(user.organizationId, {
      page: query['page'] ? Number(query['page']) : undefined,
      limit: query['limit'] ? Number(query['limit']) : undefined,
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.videoService.findOne(user.organizationId, id);
  }

  @Post('generate')
  async generate(@Body() dto: GenerateVideoDto, @CurrentUser() user: ReqUser) {
    return this.videoService.generate(user.organizationId, dto);
  }

  @Post('from-images')
  async fromImages(
    @Body() dto: ImageToVideoDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.videoService.fromImages(user.organizationId, dto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.videoService.remove(user.organizationId, id);
  }
}
