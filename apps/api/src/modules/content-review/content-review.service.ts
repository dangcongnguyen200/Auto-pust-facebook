import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { hash } from 'crypto';

export interface ImportedContent {
  id: string;
  organizationId: string;
  sourceUrl: string;
  title: string;
  content: string;
  excerpt: string;
  featuredImage: string | null;
  images: string[];
  publishedDate: Date | null;
  lastSynced: Date;
  status: 'pending' | 'approved' | 'rejected';
  source: 'website' | 'rss' | 'sitemap' | 'api' | 'manual';
  metadata: any;
  hash: string;
}

@Injectable()
export class ContentReviewService {
  constructor(private prisma: PrismaService) {}

  async getImportedContent(
    status?: 'pending' | 'approved' | 'rejected',
    limit: number = 20,
  ) {
    const where = status
      ? { status, organizationId: undefined }
      : {};

    return this.prisma.externalContent.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async approveContent(id: string) {
    return this.prisma.externalContent.update({
      where: { id },
      data: { status: 'approved', approvedAt: new Date() } as any,
    });
  }

  async rejectContent(id: string, reason: string) {
    return this.prisma.externalContent.update({
      where: { id },
      data: { status: 'rejected', rejectedReason: reason } as any,
    });
  }

  async importToContent(id: string) {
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

  async getContent(id: string) {
    return this.prisma.externalContent.findFirst({
      where: { id },
    });
  }
}