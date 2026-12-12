import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { ExternalWebsiteService } from '../external-website/external-website.service';

@Injectable()
export class WebsiteSyncService {
  constructor(
    private prisma: PrismaService,
    private externalWebsiteService: ExternalWebsiteService,
  ) {}

  async syncWebsite(url: string, orgId: string, force = false): Promise<any> {
    // Check if website already exists
    const existing = await this.prisma.externalWebsite.findFirst({
      where: { url, organizationId: orgId },
    });

    let result: any;

    if (existing) {
      // Sync existing website
      result = await this.externalWebsiteService.syncWebsite(existing.id);
    } else {
      // Create new website entry and sync
      const website = await this.externalWebsiteService.create({
        url,
        organizationId: orgId,
      });
      result = await this.externalWebsiteService.syncWebsite(website.id);
    }

    // Create sync job record
    await this.prisma.externalContent.create({
      data: {
        organizationId: orgId,
        sourceUrl: url,
        title: 'Synced website',
        content: 'Website synced content',
        contentType: 'website',
        status: 'synced',
      },
    });

    return result;
  }

  async getSyncHistory(orgId: string, limit = 20) {
    return this.prisma.externalContent.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async detectChanges(url: string, orgId: string): Promise<{
    hasChanges: boolean;
    newContent: boolean;
    lastModified: Date | null;
  }> {
    // Check if website has been synced before
    const website = await this.prisma.externalWebsite.findFirst({
      where: { url, organizationId: orgId },
    });

    if (!website) {
      return { hasChanges: false, newContent: false, lastModified: null };
    }

    // Get last sync info
    const lastSync = await this.prisma.externalContent.findFirst({
      where: { sourceUrl: website.url, organizationId: website.organizationId },
      orderBy: { createdAt: 'desc' },
    });

    if (!lastSync || lastSync.status !== 'synced') {
      return { hasChanges: true, newContent: true, lastModified: null };
    }

    return {
      hasChanges: false,
      newContent: false,
      lastModified: lastSync.createdAt,
    };
  }
}