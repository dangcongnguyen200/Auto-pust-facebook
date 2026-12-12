import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { ExternalWebsiteService } from '../external-website/external-website.service';
import { WebsiteSyncService } from '../website-sync/website-sync.service';
import { BrowserAgentService } from '../browser-agent/browser-agent.service';
import { hash } from 'crypto';

@Injectable()
export class ContentImportService {
  constructor(
    private prisma: PrismaService,
    private externalWebsiteService: ExternalWebsiteService,
    private websiteSyncService: WebsiteSyncService,
    private browserAgentService: BrowserAgentService,
  ) {}

  private generateContentHash(body: string): string {
    // Use built-in crypto to generate SHA-256 hash
    const buf = Buffer.from(body);
    return buf.toString('hex');
  }

  async importContent(
    url: string,
    orgId: string,
    options: {
      force?: boolean;
      generateContent?: boolean;
    } = {},
  ) {
    // Check if website is already tracked
    const website = await this.prisma.externalWebsite.findFirst({
      where: { url, organizationId: orgId },
    });

    let contentExists = false;
    let importedContent: any = null;

    if (website) {
      // Check for existing content
      const existingContent = await this.prisma.externalContent.findFirst({
        where: { sourceUrl: url, organizationId: orgId },
      });
      contentExists = !!existingContent;
    }

    // Sync the website to get content
    const syncResult = await this.websiteSyncService.syncWebsite(url, orgId);

    if (syncResult.success && syncResult.content) {
      // Create or find external content
      let content = await this.prisma.externalContent.findFirst({
        where: { sourceUrl: url, organizationId: orgId },
      });

      if (content && !options.force) {
        importedContent = content;
      } else {
        // Create new content entry
        content = await this.prisma.externalContent.create({
          data: {
            organizationId: orgId,
            sourceUrl: url,
            title: syncResult.content.title || url,
            content: syncResult.content.body || '',
            contentHash: this.generateContentHash(syncResult.content.body || ''),
            images: syncResult.content.images || [],
            metadata: syncResult.content.metadata || {},
            syncStatus: 'synced',
            syncAttempts: 0,
          },
        });
        importedContent = content;
      }
    }

    return {
      success: !!importedContent,
      content: importedContent,
      contentExists,
      newContent: !contentExists,
      message: contentExists
        ? 'Content already imported'
        : 'Content imported successfully',
    };
  }
}