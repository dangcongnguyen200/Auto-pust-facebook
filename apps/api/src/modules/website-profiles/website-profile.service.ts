import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';

export interface FailureHistoryEntry {
  timestamp: Date;
  error: string;
  resolved: boolean;
}

export interface WebsiteProfile {
  id: string;
  websiteId: string;
  domain: string;
  discoveryResult: any;
  extractorType: 'generic' | 'rss' | 'sitemap' | 'json-ld' | 'api' | 'custom';
  rssUrl?: string;
  sitemapUrl?: string;
  articleUrlPatterns: string[];
  contentSelectors: {
    title: string;
    content: string;
    featuredImage: string;
    images: string[];
    author?: string;
    publishedDate?: string;
    updatedDate?: string;
  };
  paginationRules?: {
    hasNextPage: boolean;
    nextPageSelector: string;
    maxPages: number;
  };
  rateLimits: {
    requestsPerMinute: number;
    maxConcurrent: number;
  };
  lastSuccessfulExtraction: Date;
  failureHistory: FailureHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class WebsiteProfileService {
  constructor(private prisma: PrismaService) {}

  async createProfile(websiteId: string, orgId: string, domain: string) {
    return this.prisma.websiteProfile.create({
      data: {
        organizationId: orgId,
        websiteId,
        domain,
        discoveryResult: {},
        extractorType: 'generic',
        articleUrlPatterns: [],
        contentSelectors: {
          title: '',
          content: '',
          featuredImage: '',
          images: [],
        },
        rateLimits: {
          requestsPerMinute: 30,
          maxConcurrent: 2,
        },
        lastSuccessfulExtraction: new Date(),
        failureHistory: [],
        paginationRules: {
          hasNextPage: false,
          nextPageSelector: '',
          maxPages: 100,
        },
      },
    });
  }

  async getProfile(websiteId: string, orgId: string) {
    return this.prisma.websiteProfile.findFirst({
      where: { websiteId, organizationId: orgId },
    });
  }

  async updateProfile(
    websiteId: string,
    orgId: string,
    updates: Partial<WebsiteProfile>,
  ) {
    // `websiteProfile.update` chỉ nhận khoá unique — id/websiteId không phải unique.
    // Vì vậy tìm bản ghi theo (websiteId, organizationId) rồi update theo id.
    const profile = await this.prisma.websiteProfile.findFirst({
      where: { websiteId, organizationId: orgId },
      select: { id: true },
    });

    if (!profile) {
      throw new BadRequestException(
        `Website profile không tồn tại cho website ${websiteId}`,
      );
    }

    return this.prisma.websiteProfile.update({
      where: { id: profile.id },
      data: updates as Parameters<
        typeof this.prisma.websiteProfile.update
      >[0]['data'],
    });
  }

  async recordExtraction(
    websiteId: string,
    orgId: string,
    success: boolean,
    error?: string,
  ) {
    const profile = await this.prisma.websiteProfile.findFirst({
      where: { websiteId, organizationId: orgId },
      select: { id: true, lastSuccessfulExtraction: true, failureHistory: true },
    });

    if (!profile) {
      return;
    }

    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const failureHistoryArray: FailureHistoryEntry[] = Array.isArray(
      profile.failureHistory,
    )
      ? (profile.failureHistory as unknown as FailureHistoryEntry[])
      : [];

    const updatedFailureHistory = failureHistoryArray.filter((entry) => {
      const at = new Date(entry?.timestamp ?? 0).getTime();
      return Number.isFinite(at) && at >= thirtyDaysAgo;
    });

    return this.prisma.websiteProfile.update({
      where: { id: profile.id },
      data: {
        lastSuccessfulExtraction: success
          ? new Date()
          : profile.lastSuccessfulExtraction,
        failureHistory: [
          ...updatedFailureHistory,
          {
            timestamp: new Date(),
            error: error ?? '',
            resolved: success,
          },
        ] as unknown as Parameters<
          typeof this.prisma.websiteProfile.update
        >[0]['data']['failureHistory'],
      },
    });
  }
}