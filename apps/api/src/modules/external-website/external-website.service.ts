import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { resolveStorageRoot } from '@ama/shared';

export interface ExternalWebsite {
  id: string;
  url: string;
  title?: string;
  description?: string;
  canonicalUrl?: string;
  status: 'active' | 'inactive' | 'error';
  lastChecked: Date;
  contentHash?: string;
  syncStatus: 'pending' | 'success' | 'failed' | 'skipped';
  syncLastAttempt?: Date;
  syncLastSuccess?: Date;
  metadata: {
    type: 'website' | 'rss' | 'sitemap' | 'api' | 'unknown';
    source?: string;
    fetchError?: string;
  };
  metadataLastChecked?: Date;
  organizationId: string;
}

export interface WebsiteSyncResult {
  success: boolean;
  content?: any;
  error?: string;
  newContent: boolean;
  duplicate: boolean;
}

@Injectable()
export class ExternalWebsiteService {
  constructor(private readonly prisma: PrismaService) {}

  private async normalizeWebsite(website: any): Promise<ExternalWebsite> {
    return {
      id: website.id,
      url: website.url,
      title: website.title || undefined,
      description: website.description,
      canonicalUrl: website.canonicalUrl,
      status: website.status,
      lastChecked: website.lastChecked ? new Date(website.lastChecked) : new Date(),
      contentHash: website.contentHash,
      syncStatus: website.syncStatus,
      syncLastAttempt: website.syncLastAttempt ? new Date(website.syncLastAttempt) : undefined,
      syncLastSuccess: website.syncLastSuccess ? new Date(website.syncLastSuccess) : undefined,
      metadata: website.metadata,
      metadataLastChecked: website.metadataLastChecked ? new Date(website.metadataLastChecked) : undefined,
      organizationId: website.organizationId,
    };
  }

  async findByUrl(url: string, orgId: string): Promise<ExternalWebsite | null> {
    const result = await this.prisma.externalWebsite.findFirst({
      where: { url, organizationId: orgId },
    });
    if (!result) return null;
    return this.normalizeWebsite(result);
  }

  async findAllByOrganization(orgId?: string): Promise<ExternalWebsite[]> {
    const results = orgId
      ? await this.prisma.externalWebsite.findMany({
          where: { organizationId: orgId },
        })
      : await this.prisma.externalWebsite.findMany();
    return (await Promise.all(results.map((w) => this.normalizeWebsite(w)))) as ExternalWebsite[];
  }

  async findByIdAndOrg(id: string, orgId: string): Promise<ExternalWebsite | null> {
    const result = await this.prisma.externalWebsite.findFirst({
      where: { id, organizationId: orgId },
    });
    if (!result) return null;
    return this.normalizeWebsite(result);
  }

  async create(data: {
    url: string;
    organizationId: string;
    metadata?: any;
  }): Promise<ExternalWebsite> {
    const result = await this.prisma.externalWebsite.create({
      data: {
        url: data.url,
        organizationId: data.organizationId,
        metadata: data.metadata || {},
        status: 'active',
        lastChecked: new Date(),
        syncStatus: 'pending',
        syncLastAttempt: new Date(),
        metadataLastChecked: new Date(),
      },
    });
    return this.normalizeWebsite(result);
  }

  async updateStatus(
    id: string,
    status: 'active' | 'inactive' | 'error',
    error?: string,
  ): Promise<ExternalWebsite> {
    const website = await this.prisma.externalWebsite.findFirst({
      where: { id },
    });

    const metadataError: Record<string, unknown> = {};
    if (website?.metadata && typeof website.metadata === 'object') {
      metadataError.fetchError = error;
    } else if (error) {
      metadataError.fetchError = error;
    }

    const result = await this.prisma.externalWebsite.update({
      where: { id },
      data: {
        status,
        ...(Object.keys(metadataError).length > 0 && { metadata: metadataError as any }),
        lastChecked: new Date(),
        syncLastAttempt: new Date(),
      },
    });
    return this.normalizeWebsite(result);
  }

  async syncWebsite(id: string): Promise<WebsiteSyncResult> {
    const website = await this.prisma.externalWebsite.findFirst({
      where: { id },
    });
    
    if (!website) {
      return { success: false, newContent: false, duplicate: false, error: 'Website not found' };
    }

    try {
      // Fetch website content based on type
      let content: any = null;
      let error: string | undefined;
      
      // Try to fetch based on metadata type
      const metadata = website.metadata as { type?: string } | null;
      if (metadata?.type === 'rss') {
        // Fetch RSS
        const fetch = await this.fetchRSS(website.url);
        if (fetch.success) {
          content = fetch.data;
        } else {
          error = fetch.error;
        }
      } else if (metadata?.type === 'sitemap') {
        // Fetch sitemap
        const fetch = await this.fetchSitemap(website.url);
        if (fetch.success) {
          content = fetch.data;
        } else {
          error = fetch.error;
        }
      } else {
        // General website fetch
        const fetch = await this.fetchWebsite(website.url);
        if (fetch.success) {
          content = fetch.data;
        } else {
          error = fetch.error;
        }
      }

      if (content && !error) {
        // Check for duplicates
        const existingContent = await this.prisma.externalContent.findFirst({
          where: { sourceUrl: website.url, organizationId: website.organizationId },
        });

        return {
          success: true,
          content,
          newContent: !existingContent,
          duplicate: !!existingContent,
          error: undefined,
        };
      }

      return {
        success: false,
        newContent: false,
        duplicate: false,
        error: error || 'Failed to fetch website content',
      };
    } catch (err) {
      return {
        success: false,
        newContent: false,
        duplicate: false,
        error: err instanceof Error ? err.message : 'Unknown error',
      };
    }
  }

  private async fetchWebsite(url: string): Promise<{ success: boolean; data: any; error?: string }> {
    // Simple HTTP fetch - in production would use proper HTTP client
    // This is a placeholder implementation
    return { success: false, data: null, error: 'HTTP fetch not implemented' };
  }

  private async fetchWithSecurity(url: string): Promise<{ success: boolean; data: any; error?: string }> {
    // Block localhost and private IPs
    const blockedHosts = ['localhost', '127.0.0.1', '0.0.0.0', '::1'];
    try {
      const hostname = new URL(url).hostname.toLowerCase();
      if (blockedHosts.some(h => hostname === h || hostname.startsWith(h + '.'))) {
        return { success: false, data: null, error: 'URL blocked: localhost/private IP not allowed' };
      }
      // In production, would use proper HTTP client with timeout, MIME type validation, etc.
      return { success: false, data: null, error: 'HTTP fetch not implemented - security restrictions apply' };
    } catch (err) {
      return { success: false, data: null, error: err instanceof Error ? err.message : 'Invalid URL' };
    }
  }

  private async fetchRSS(url: string): Promise<{ success: boolean; data: any; error?: string }> {
    // RSS fetch placeholder
    return { success: false, data: null, error: 'RSS fetch not implemented' };
  }

  private async fetchSitemap(url: string): Promise<{ success: boolean; data: any; error?: string }> {
    // Sitemap fetch placeholder
    return { success: false, data: null, error: 'Sitemap fetch not implemented' };
  }
}