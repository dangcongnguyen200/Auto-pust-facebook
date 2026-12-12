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
import { ContentService } from './content.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles, CurrentUser } from '../auth/roles.decorator';
import {
  CreateContentDto,
  UpdateContentDto,
  GenerateContentDto,
} from './content.dto';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('content')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ContentController {
  constructor(private readonly contentService: ContentService) {}

  @Get()
  async list(
    @Query() query: Record<string, string>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.contentService.findAll(user.organizationId, {
      page: query['page'] ? Number(query['page']) : undefined,
      limit: query['limit'] ? Number(query['limit']) : undefined,
      status: query['status'],
      search: query['search'],
      brandId: query['brandId'],
      campaignId: query['campaignId'],
    });
  }

  @Post('bulk-generate')
  async bulkGenerate(
    @Body()
    body: {
      topic: string;
      count: number;
      brandId?: string;
      campaignId?: string;
      tone?: string;
    },
    @CurrentUser() user: ReqUser,
  ) {
    return this.contentService.bulkGenerate(
      user.organizationId,
      user.userId,
      body,
    );
  }

  @Get(':id')
  async detail(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.contentService.findOne(user.organizationId, id);
  }

  @Post()
  async create(@Body() dto: CreateContentDto, @CurrentUser() user: ReqUser) {
    return this.contentService.create(dto, user.organizationId, user.userId);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateContentDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.contentService.update(
      user.organizationId,
      id,
      dto,
      user.userId,
    );
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.contentService.remove(user.organizationId, id, user.userId);
  }

  @Post(':id/duplicate')
  async duplicate(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.contentService.duplicate(user.organizationId, id, user.userId);
  }

  @Post(':id/media')
  async attachMedia(
    @Param('id') id: string,
    @Body() body: { mediaAssetId: string; role?: string },
    @CurrentUser() user: ReqUser,
  ) {
    return this.contentService.attachMedia(
      user.organizationId,
      id,
      body.mediaAssetId,
      body.role,
    );
  }

  @Delete(':id/media/:mediaAssetId')
  async detachMedia(
    @Param('id') id: string,
    @Param('mediaAssetId') mediaAssetId: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.contentService.detachMedia(
      user.organizationId,
      id,
      mediaAssetId,
    );
  }

  @Post(':id/generate')
  async generate(
    @Param('id') id: string,
    @Body() dto: GenerateContentDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.contentService.generate(user.organizationId, id, dto);
  }

  @Post(':id/ai-transform')
  async aiTransform(
    @Param('id') id: string,
    @Body() body: { mode: string; text?: string; customInstruction?: string },
    @CurrentUser() user: ReqUser,
  ) {
    return this.contentService.aiTransform(user.organizationId, id, body);
  }

  @Post(':id/submit-approval')
  async submitApproval(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.contentService.submitApproval(
      user.organizationId,
      id,
      user.userId,
    );
  }

  @Post(':id/approve')
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'APPROVER', 'REVIEWER')
  async approve(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.contentService.approveContent(
      user.organizationId,
      id,
      user.userId,
    );
  }

  @Post(':id/reject')
  @Roles('OWNER', 'ADMIN', 'MANAGER', 'APPROVER', 'REVIEWER')
  async reject(
    @Param('id') id: string,
    @Body() body: { reason?: string },
    @CurrentUser() user: ReqUser,
  ) {
    return this.contentService.rejectContent(
      user.organizationId,
      id,
      user.userId,
      body?.reason,
    );
  }

  @Get(':id/variants')
  async variants(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.contentService.getVariants(user.organizationId, id);
  }

  @Post(':id/variants/:variantId/select')
  async selectVariant(
    @Param('id') id: string,
    @Param('variantId') variantId: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.contentService.selectVariant(
      user.organizationId,
      id,
      variantId,
    );
  }

  @Get(':id/versions')
  async versions(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.contentService.getVersions(user.organizationId, id);
  }

  @Post(':id/versions/:versionId/restore')
  async restoreVersion(
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.contentService.restoreVersion(
      user.organizationId,
      id,
      versionId,
    );
  }
}
