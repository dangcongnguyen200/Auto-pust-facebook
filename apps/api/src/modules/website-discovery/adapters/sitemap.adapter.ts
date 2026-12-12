import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma.service';

@Injectable()
export class SitemapAdapter {
  constructor(private prisma: PrismaService) {}

  async extract(url: string): Promise<any> {
    // Placeholder for sitemap extraction
    // In full implementation, would parse sitemap XML
    return {
      urls: [],
      lastmod: new Date(),
      changefreq: ' daily ',
      priority: 0.5,
    };
}
  }