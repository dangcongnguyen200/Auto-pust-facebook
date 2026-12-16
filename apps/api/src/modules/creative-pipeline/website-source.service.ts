import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { Queue } from 'bull';
import { InjectQueue } from '@nestjs/bull';
import { pickAutoTopic } from '@ama/shared';
import * as crypto from 'crypto';

/**
 * Liên kết website tùy ý người dùng yêu cầu (nguồn nội dung):
 * thêm website bằng URL -> tự khám phá RSS/Atom/sitemap/JSON-LD/meta
 * -> nhập bài mới vào ExternalContent (chống trùng theo sourceUrl/hash)
 * -> tùy chọn đưa 1 bài vào Creative Pipeline để Content Studio viết lại
 * theo brand voice, sinh ảnh/video/thumbnail và tạo job đăng chờ duyệt.
 *
 * An toàn: chỉ http/https công khai, chặn localhost/IP private/metadata,
 * timeout + giới hạn dung lượng, không gửi cookie/credential của người dùng.
 * Module cũ websites/website-discovery/website-sync/content-import là
 * placeholder giả lập nên không đăng ký; service này là đường thật tối thiểu.
 */

interface FeedItem {
  title: string;
  link: string;
  description: string;
  publishedAt?: Date;
  image?: string;
}

const MAX_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;

function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tag(block: string, name: string): string {
  const m = block.match(
    new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'),
  );
  return m ? decodeEntities(m[1]) : '';
}

export function assertPublicUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
  } catch {
    throw new BadRequestException('URL không hợp lệ');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new BadRequestException('Chỉ hỗ trợ URL http/https');
  }
  const host = url.hostname.toLowerCase();
  const privateHost =
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host) ||
    host === '::1' ||
    host === '0.0.0.0';
  if (privateHost) {
    throw new BadRequestException(
      'Không cho phép liên kết localhost/IP private (chống SSRF)',
    );
  }
  return url;
}

@Injectable()
export class WebsiteSourceService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('creative.pipeline') private readonly pipelineQueue: Queue,
  ) {}

  private async fetchText(url: string): Promise<{ text: string; finalUrl: string; contentType: string }> {
    assertPublicUrl(url);
    const res = await fetch(url, {
      headers: {
        'user-agent': 'AMA-Publishing/1.0 (+website-source-import)',
        accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.5',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    assertPublicUrl(res.url);
    if (!res.ok) throw new BadRequestException(`Tải nguồn thất bại: HTTP ${res.status} tại ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) {
      throw new BadRequestException('Nguồn quá lớn (>2MB), từ chối nhập');
    }
    return {
      text: buf.toString('utf8'),
      finalUrl: res.url,
      contentType: res.headers.get('content-type') ?? '',
    };
  }

  private parseFeed(xml: string, baseUrl: string): FeedItem[] {
    const items: FeedItem[] = [];
    const blocks =
      xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ??
      xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ??
      [];
    for (const block of blocks.slice(0, 30)) {
      let link = tag(block, 'link');
      if (!link) {
        const m = block.match(/<link[^>]+href=["']([^"']+)["']/i);
        link = m ? decodeEntities(m[1]) : '';
      }
      const title = tag(block, 'title');
      if (!title || !link) continue;
      try {
        link = new URL(link, baseUrl).toString();
      } catch {
        continue;
      }
      const dateRaw = tag(block, 'pubDate') || tag(block, 'published') || tag(block, 'updated');
      const imageMatch = block.match(
        /(?:media:content|media:thumbnail|enclosure)[^>]+url=["']([^"']+)["']/i,
      );
      items.push({
        title,
        link,
        description:
          tag(block, 'description') || tag(block, 'summary') || tag(block, 'content:encoded'),
        publishedAt: dateRaw && !Number.isNaN(Date.parse(dateRaw)) ? new Date(dateRaw) : undefined,
        image: imageMatch ? decodeEntities(imageMatch[1]) : undefined,
      });
    }
    return items;
  }

  private parseSitemap(xml: string): FeedItem[] {
    const urls = [...xml.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)]
      .map((m) => decodeEntities(m[1]))
      .filter((u) => u.startsWith('http'));
    // Sitemap index chứa sitemap con; chỉ lấy URL bài viết khi không phải .xml
    return urls
      .filter((u) => !u.endsWith('.xml'))
      .slice(0, 30)
      .map((link) => ({
        title: decodeURIComponent(
          link.replace(/\/$/, '').split('/').pop() ?? link,
        ).replace(/[-_]/g, ' '),
        link,
        description: '',
      }));
  }

  private discoverFromHtml(html: string, baseUrl: string) {
    const feedLinks = [
      ...html.matchAll(
        /<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]*>/gi,
      ),
    ]
      .map((m) => m[0].match(/href=["']([^"']+)["']/i)?.[1])
      .filter(Boolean)
      .map((href) => new URL(decodeEntities(href as string), baseUrl).toString());
    const title =
      decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '') || null;
    const description =
      decodeEntities(
        html.match(
          /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']*)["']/i,
        )?.[1] ?? '',
      ) || null;
    const jsonLdTypes = [
      ...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi),
    ]
      .map((m) => {
        try {
          const parsed = JSON.parse(m[1].trim());
          return Array.isArray(parsed)
            ? parsed.map((x) => x?.['@type']).filter(Boolean)
            : [parsed?.['@type']].filter(Boolean);
        } catch {
          return [];
        }
      })
      .flat();
    return { feedLinks, title, description, jsonLdTypes };
  }

  /** Khám phá nguồn: thử URL gốc, RSS alternate, /feed, sitemap.xml, robots.txt. */
  async discover(rawUrl: string) {
    const url = assertPublicUrl(rawUrl);
    const tried: { url: string; ok: boolean; note: string }[] = [];
    let items: FeedItem[] = [];
    let sourceKind: 'rss' | 'sitemap' | 'html' = 'html';
    let sourceUrl = url.toString();
    let siteTitle: string | null = null;
    let siteDescription: string | null = null;
    let jsonLdTypes: string[] = [];

    const first = await this.fetchText(url.toString());
    sourceUrl = first.finalUrl;
    const isXml =
      /xml/.test(first.contentType) || /^\s*<\?xml/.test(first.text);
    if (isXml) {
      items = this.parseFeed(first.text, first.finalUrl);
      if (items.length > 0) sourceKind = 'rss';
      else {
        items = this.parseSitemap(first.text);
        if (items.length > 0) sourceKind = 'sitemap';
      }
      tried.push({ url: sourceUrl, ok: items.length > 0, note: `${sourceKind}, ${items.length} mục` });
    }

    if (items.length === 0 && !isXml) {
      const found = this.discoverFromHtml(first.text, first.finalUrl);
      siteTitle = found.title;
      siteDescription = found.description;
      jsonLdTypes = found.jsonLdTypes;
      const candidates = [
        ...found.feedLinks,
        new URL('/feed', first.finalUrl).toString(),
        new URL('/rss.xml', first.finalUrl).toString(),
        new URL('/sitemap.xml', first.finalUrl).toString(),
      ];
      for (const candidate of [...new Set(candidates)]) {
        try {
          const res = await this.fetchText(candidate);
          const feedItems = this.parseFeed(res.text, res.finalUrl);
          if (feedItems.length > 0) {
            items = feedItems;
            sourceKind = 'rss';
            sourceUrl = res.finalUrl;
            tried.push({ url: candidate, ok: true, note: `rss, ${items.length} mục` });
            break;
          }
          const sitemapItems = this.parseSitemap(res.text);
          if (sitemapItems.length > 0) {
            items = sitemapItems;
            sourceKind = 'sitemap';
            sourceUrl = res.finalUrl;
            tried.push({ url: candidate, ok: true, note: `sitemap, ${items.length} mục` });
            break;
          }
          tried.push({ url: candidate, ok: false, note: 'không có mục nào' });
        } catch (err) {
          tried.push({
            url: candidate,
            ok: false,
            note: err instanceof Error ? err.message : String(err),
          });
        }
      }
      if (items.length === 0 && siteTitle) {
        items = [
          {
            title: siteTitle,
            link: first.finalUrl,
            description: siteDescription ?? '',
          },
        ];
        sourceKind = 'html';
      }
    }

    return {
      websiteUrl: url.toString(),
      sourceUrl,
      sourceKind,
      siteTitle,
      siteDescription,
      jsonLdTypes,
      tried,
      items: items.slice(0, 20),
    };
  }

  async addWebsite(
    organizationId: string,
    dto: { url: string; name?: string; maxItems?: number },
  ) {
    const discovered = await this.discover(dto.url);
    if (discovered.items.length === 0) {
      throw new BadRequestException(
        'Không khám phá được RSS/sitemap/nội dung từ website này',
      );
    }
    const website = await this.prisma.externalWebsite.upsert({
      where: { url: discovered.websiteUrl },
      create: {
        url: discovered.websiteUrl,
        organizationId,
        name: dto.name || discovered.siteTitle || new URL(discovered.websiteUrl).hostname,
        title: discovered.siteTitle,
        description: discovered.siteDescription,
        canonicalUrl: discovered.sourceUrl,
        status: 'active',
        lastChecked: new Date(),
        syncStatus: 'success',
        syncLastAttempt: new Date(),
        syncLastSuccess: new Date(),
        metadata: {
          type: discovered.sourceKind,
          sourceUrl: discovered.sourceUrl,
          jsonLdTypes: discovered.jsonLdTypes,
          tried: discovered.tried,
        } as object,
      },
      update: {
        organizationId,
        title: discovered.siteTitle,
        description: discovered.siteDescription,
        canonicalUrl: discovered.sourceUrl,
        status: 'active',
        lastChecked: new Date(),
        syncStatus: 'success',
        syncLastAttempt: new Date(),
        syncLastSuccess: new Date(),
        metadata: {
          type: discovered.sourceKind,
          sourceUrl: discovered.sourceUrl,
          jsonLdTypes: discovered.jsonLdTypes,
          tried: discovered.tried,
        } as object,
      },
    });
    const imported = await this.importItems(
      organizationId,
      discovered.items,
      dto.maxItems ?? 5,
      discovered.sourceKind,
      website.id,
    );
    return { website, discovery: { ...discovered, items: undefined }, imported };
  }

  private async importItems(
    organizationId: string,
    items: FeedItem[],
    maxItems: number,
    sourceKind: string,
    websiteId?: string,
  ) {
    let created = 0;
    let skipped = 0;
    const ids: string[] = [];
    for (const item of items.slice(0, Math.min(Math.max(maxItems, 1), 20))) {
      const existing = await this.prisma.externalContent.findFirst({
        where: { sourceUrl: item.link },
      });
      if (existing) {
        skipped++;
        ids.push(existing.id);
        continue;
      }
      const hash = crypto
        .createHash('sha256')
        .update(`${item.link}\n${item.title}\n${item.description}`)
        .digest('hex');
      const row = await this.prisma.externalContent.create({
        data: {
          organizationId,
          sourceUrl: item.link,
          title: item.title.slice(0, 300),
          content: item.description || item.title,
          excerpt: item.description.slice(0, 500) || null,
          contentType: 'post',
          status: 'draft',
          publishedAt: item.publishedAt,
          contentHash: hash,
          images: item.image ? [{ url: item.image }] : [],
          metadata: { sourceKind, websiteId: websiteId ?? null } as object,
          syncStatus: 'synced',
        },
      });
      created++;
      ids.push(row.id);
    }
    return { created, skipped, externalContentIds: ids };
  }

  async listWebsites(organizationId: string) {
    return this.prisma.externalWebsite.findMany({
      where: { organizationId },
      orderBy: { lastChecked: 'desc' },
    });
  }

  async syncWebsite(organizationId: string, id: string, maxItems = 5) {
    const website = await this.prisma.externalWebsite.findFirst({
      where: { id, organizationId },
    });
    if (!website) throw new NotFoundException('Không tìm thấy website đã liên kết');
    const discovered = await this.discover(website.url);
    const imported = await this.importItems(
      organizationId,
      discovered.items,
      maxItems,
      discovered.sourceKind,
    );
    await this.prisma.externalWebsite.update({
      where: { id },
      data: {
        lastChecked: new Date(),
        syncStatus: 'success',
        syncLastAttempt: new Date(),
        syncLastSuccess: new Date(),
      },
    });
    return { websiteId: id, sourceKind: discovered.sourceKind, imported };
  }

  /**
   * Đưa 1 bài đã nhập từ website vào Creative Pipeline:
   * Content Studio viết lại theo brand voice (không sao chép nguyên văn,
   * ghi nguồn), rồi ảnh/video/thumbnail/job đăng chờ duyệt.
   */
  async importToPipeline(
    organizationId: string,
    userId: string,
    dto: {
      websiteId?: string;
      externalContentId?: string;
      brandId?: string;
      channelId?: string;
      aspectRatio?: string;
    },
  ) {
    const external = dto.externalContentId
      ? await this.prisma.externalContent.findFirst({
          where: { id: dto.externalContentId, organizationId },
        })
      : await this.prisma.externalContent.findFirst({
          where: {
            organizationId,
            ...(dto.websiteId
              ? { metadata: { path: ['websiteId'], equals: dto.websiteId } }
              : {}),
          },
          orderBy: { createdAt: 'desc' },
        });
    const externalRow =
      external ??
      (dto.websiteId
        ? await this.prisma.externalContent.findFirst({
            where: { organizationId },
            orderBy: { createdAt: 'desc' },
          })
        : null);
    if (!externalRow) {
      throw new BadRequestException('Chưa có nội dung website nào đã nhập');
    }
    const brand = dto.brandId
      ? await this.prisma.brand.findFirst({
          where: { id: dto.brandId, organizationId },
        })
      : await this.prisma.brand.findFirst({
          where: { organizationId },
          orderBy: { createdAt: 'asc' },
        });
    const picked = pickAutoTopic({
      brand,
      topic: externalRow.title,
    });
    const content = await this.prisma.content.create({
      data: {
        organizationId,
        userId,
        brandId: brand?.id,
        title: picked.title,
        prompt: [
          picked.prompt,
          '',
          'Dựa trên thông tin nguồn dưới đây, viết lại hoàn toàn bằng lời của thương hiệu, không sao chép nguyên văn, không bịa thêm số liệu ngoài nguồn.',
          `Nguồn: ${externalRow.sourceUrl}`,
          `Tiêu đề nguồn: ${externalRow.title}`,
          `Tóm tắt nguồn: ${(externalRow.excerpt || externalRow.content).slice(0, 1500)}`,
        ].join('\n'),
        status: 'DRAFT',
        aiMetadata: {
          pipeline: {
            status: 'QUEUED',
            topic: picked.topic,
            angle: picked.angle,
            topicSource: 'website-import',
            imagePrompt: picked.imagePrompt,
            sourceUrl: externalRow.sourceUrl,
            externalContentId: externalRow.id,
            steps: [],
            queuedAt: new Date().toISOString(),
          },
        } as object,
      },
    });
    const job = await this.pipelineQueue.add(
      'run',
      {
        contentId: content.id,
        organizationId,
        userId,
        brandId: brand?.id,
        channelId: dto.channelId,
        aspectRatio: dto.aspectRatio ?? '9:16',
        withImage: true,
        withVideo: true,
        withThumbnail: true,
        createPublishingJob: true,
      },
      { attempts: 1 },
    );
    return {
      contentId: content.id,
      externalContentId: externalRow.id,
      sourceUrl: externalRow.sourceUrl,
      pipelineJobId: String(job.id),
      status: 'QUEUED',
    };
  }
}
