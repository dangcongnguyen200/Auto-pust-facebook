import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { ExternalWebsiteService } from '../external-website/external-website.service';
import { WebsiteSyncService } from '../website-sync/website-sync.service';

@Injectable()
export class WebsiteManagerService {
  constructor(
    private prisma: PrismaService,
    private externalWebsiteService: ExternalWebsiteService,
    private websiteSyncService: WebsiteSyncService,
  ) {}

  async addWebsite(url: string, name: string | null, orgId: string) {
    // Validate URL
    if (!url) {
      throw new BadRequestException('URL is required');
    }

    // Check if website already exists
    const existing = await this.prisma.externalWebsite.findFirst({
      where: { url, organizationId: orgId },
    });

    if (existing) {
      return { status: 'exists', website: existing };
    }

    // Create new website entry
    const website = await this.prisma.externalWebsite.create({
      data: {
        url,
        organizationId: orgId,
        name: name || this.extractDomain(url),
        status: 'pending',
        lastChecked: new Date(),
        syncStatus: 'pending',
        metadata: {
          type: 'unknown',
          discoveryMethod: 'manual',
        },
      },
    });

    // Attempt initial discovery
    try {
      await this.websiteSyncService.syncWebsite(website.url, orgId);
    } catch (error) {
      // Initial sync may fail, that's OK
      console.log('Initial sync failed, website created for later sync');
    }

    return { status: 'created', website };
  }

  async addMultipleWebsites(urls: string[], name: string | null, orgId: string) {
    const results: Array<{ url: string; status?: string; error?: string; website?: any }> = [];
    for (const url of urls) {
      try {
        const result = await this.addWebsite(url, name, orgId);
        results.push({ url, ...result });
      } catch (error) {
        results.push({ url, error: error.message });
      }
    }
    return results;
  }

  async importWebsitesCsv(csvContent: string, name: string | null, orgId: string) {
    // Parse CSV
    const lines = csvContent.split('\n').filter(line => line.trim());
    const urls = lines.map(line => line.trim()).filter(url => url.startsWith('http'));

    return this.addMultipleWebsites(urls, name, orgId);
  }

  async getWebsites(orgId: string) {
    return this.prisma.externalWebsite.findMany({
      where: { organizationId: orgId },
      orderBy: { lastChecked: 'desc' },
    });
  }

  async getByPlatform(platform: string, orgId: string) {
    return this.prisma.externalWebsite.findMany({
      where: { organizationId: orgId },
      // In a full implementation, would filter by metadata.type
      take: 100,
    });
  }

  async getWebsite(id: string, orgId: string) {
    const website = await this.prisma.externalWebsite.findFirst({
      where: { id, organizationId: orgId },
    });

    if (!website) {
      throw new BadRequestException('Website not found');
    }

    return website;
  }

  async removeWebsite(id: string, orgId: string) {
    return this.prisma.externalWebsite.delete({
      where: { id, organizationId: orgId },
    });
  }

  async updateWebsite(id: string, orgId: string, body: { name?: string; status?: string }) {
    const data: any = {};
    if (body.name) data.name = body.name;
    if (body.status) data.status = body.status;

    return this.prisma.externalWebsite.update({
      where: { id, organizationId: orgId },
      data,
    });
  }

  async extractWebsiteInfo(url: string): Promise<any> {
    // Placeholder for website discovery and extraction
    // In full implementation, would use the adaptive extraction engine
    return {
      url,
      title: null,
      description: null,
      canonicalUrl: null,
      metadata: {
        type: 'unknown',
        fetchError: 'Discovery not yet implemented',
      },
    };
  }

  private extractDomain(url: string): string {
    try {
      const domain = new URL(url).hostname;
      return domain.replace('www.', '');
    } catch {
      return url;
    }
  }
}