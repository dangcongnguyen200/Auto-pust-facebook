import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';

export interface PublishingDestination {
  id: string;
  organizationId: string;
  name: string;
  platform: 'facebook_page' | 'facebook_profile' | 'facebook_group' | 'external_website';
  url?: string;
  config?: any;
  status: 'disconnected' | 'connected' | 'error';
  lastTestAt?: Date;
  lastSuccessfulPublish: Date;
  errorCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublishingTarget {
  id: string;
  destinationId: string;
  campaignId?: string;
  contentId?: string;
  title: string;
  content: string;
  scheduledAt?: Date;
  publishedAt?: Date;
  published: boolean;
  failureCount: number;
  lastError?: string;
  status: 'pending' | 'scheduled' | 'publishing' | 'published' | 'failed' | 'cancelled';
}

@Injectable()
export class PublishingDestinationService {
  constructor(private prisma: PrismaService) {}

  async findByPlatform(type: string, orgId: string) {
    return this.prisma.publishingChannel.findMany({
      where: { type, organizationId: orgId },
    });
  }

  async findById(id: string) {
    return this.prisma.publishingChannel.findUnique({
      where: { id },
    });
  }

  async create(data: {
    organizationId: string;
    name: string;
    type: 'facebook_page' | 'facebook_profile' | 'facebook_group' | 'external_website';
    url?: string;
    config?: any;
  }) {
    return this.prisma.publishingChannel.create({
      data: {
        ...data,
        status: 'disconnected',
      },
    });
  }

  async updateStatus(id: string, status: 'disconnected' | 'connected' | 'error', errorCount?: number) {
    return this.prisma.publishingChannel.update({
      where: { id },
      data: {
        status,
        ...(errorCount !== undefined && { errorCount: errorCount + 1 }),
        lastTestAt: new Date(),
      },
    });
  }

  async updateLastSuccessfulPublish(id: string) {
    return this.prisma.publishingChannel.update({
      where: { id },
      data: { lastSuccessfulPublish: new Date() } as any,
    });
  }
}