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
import { ContentReviewService } from './content-review.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { PrismaService } from '../../prisma.service';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('content-review')
@UseGuards(JwtAuthGuard)
export class ContentReviewController {
  constructor(
    private readonly service: ContentReviewService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get imported content for review' })
  async getImportedContent(
    @Query('status') status: 'pending' | 'approved' | 'rejected' | '',
    @Query('limit') limit: number = 20,
    @CurrentUser() user: ReqUser,
  ) {
    const where = status ? { status, organizationId: user.organizationId } : {
      organizationId: user.organizationId,
    };

    return this.prisma.externalContent.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve content for import' })
  @HttpCode(HttpStatus.OK)
  async approveContent(
    @Param('id') id: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.prisma.externalContent.update({
      where: { id },
      data: { status: 'approved', approvedBy: user.userId, approvedAt: new Date() } as any,
    });
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject content import' })
  @HttpCode(HttpStatus.OK)
  async rejectContent(
    @Param('id') id: string,
    @Body() body: { reason?: string },
    @CurrentUser() user: ReqUser,
  ) {
    return this.prisma.externalContent.update({
      where: { id },
      data: { status: 'rejected', rejectedReason: body.reason, approvedBy: user.userId } as any,
    });
  }

  @Post(':id/import')
  @ApiOperation({ summary: 'Import content to AMA' })
  @HttpCode(HttpStatus.OK)
  async importToContent(
    @Param('id') id: string,
    @CurrentUser() user: ReqUser,
  ) {
    const content = await this.prisma.externalContent.findFirst({
      where: { id },
    });

    if (!content || content.status !== 'approved') {
      return { success: false, error: 'Content not approved' };
    }

    // Placeholder for importing content to AMA's content management
    return {
      success: true,
      importedId: content.id,
      message: 'Content import placeholder - actual implementation needed',
    };
  }
}