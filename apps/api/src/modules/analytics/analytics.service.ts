import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { decryptSecret } from '@ama/shared';

interface RangeParams {
  from?: string;
  to?: string;
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  private parseRange(params: RangeParams) {
    const to = params.to ? new Date(params.to) : new Date();
    const from = params.from
      ? new Date(params.from)
      : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { from, to };
  }

  /**
   * Tổng quan KPI THỰC TẾ từ DB + AnalyticsSnapshot.
   * Không tự bịa số reach/engagement giả từ hash!
   */
  async overview(organizationId: string, params: RangeParams) {
    const { from, to } = this.parseRange(params);

    const [
      contentCount,
      draftCount,
      needsReviewCount,
      approvedCount,
      scheduledCount,
      publishedJobsCount,
      failedJobsCount,
      totalImages,
      totalVideos,
      totalMedia,
      activeChannels,
      activeCampaigns,
      pendingAccountApprovals,
      snapshots,
    ] = await Promise.all([
      this.prisma.content.count({ where: { organizationId } }),
      this.prisma.content.count({ where: { organizationId, status: 'DRAFT' } }),
      this.prisma.content.count({
        where: { organizationId, status: 'NEEDS_REVIEW' },
      }),
      this.prisma.content.count({
        where: { organizationId, status: 'APPROVED' },
      }),
      this.prisma.publishingJob.count({
        where: {
          organizationId,
          status: 'PENDING',
          scheduledAt: { not: null },
        },
      }),
      this.prisma.publishingJob.count({
        where: { organizationId, status: 'PUBLISHED' },
      }),
      this.prisma.publishingJob.count({
        where: { organizationId, status: 'FAILED' },
      }),
      this.prisma.mediaAsset.count({
        where: { organizationId, type: 'IMAGE' },
      }),
      this.prisma.mediaAsset.count({
        where: { organizationId, type: 'VIDEO' },
      }),
      this.prisma.mediaAsset.count({ where: { organizationId } }),
      this.prisma.publishingChannel.count({
        where: { organizationId, status: 'CONNECTED' },
      }),
      this.prisma.campaign.count({
        where: { organizationId, status: 'ACTIVE' },
      }),
      this.prisma.user.count({ where: { status: 'PENDING' } }),
      this.prisma.analyticsSnapshot.findMany({
        where: { organizationId, syncedAt: { gte: from, lte: to } },
      }),
    ]);

    const totalReach = snapshots.reduce((s, x) => s + x.reach, 0);
    const totalImpressions = snapshots.reduce((s, x) => s + x.impressions, 0);
    const totalEngagement = snapshots.reduce((s, x) => s + x.engagement, 0);
    const totalClicks = snapshots.reduce((s, x) => s + x.clicks, 0);
    const totalReactions = snapshots.reduce((s, x) => s + x.reactions, 0);
    const totalComments = snapshots.reduce((s, x) => s + x.comments, 0);
    const totalShares = snapshots.reduce((s, x) => s + x.shares, 0);

    return {
      totalReach,
      totalImpressions,
      totalEngagement,
      engagementRate: totalReach > 0 ? totalEngagement / totalReach : 0,
      totalClicks,
      totalReactions,
      totalComments,
      totalShares,
      hasPlatformInsights: snapshots.length > 0,
      dataSource: snapshots.length > 0 ? 'facebook_insights' : 'unavailable',
      lastSyncedAt:
        snapshots.length > 0
          ? snapshots.sort(
              (a, b) => b.syncedAt.getTime() - a.syncedAt.getTime(),
            )[0].syncedAt
          : null,
      contentCount,
      draftCount,
      needsReviewCount,
      approvedCount,
      scheduledCount,
      publishedCount: publishedJobsCount,
      failedCount: failedJobsCount,
      totalImages,
      totalVideos,
      totalMedia,
      activeChannels,
      activeCampaigns,
      pendingApprovals: needsReviewCount + pendingAccountApprovals,
    };
  }

  /** Timeseries THỰC TẾ: số bài đã đăng theo ngày + reach/engagement thực (nếu đã sync) */
  async timeseries(
    organizationId: string,
    params: RangeParams & { metric?: string },
  ) {
    const { from, to } = this.parseRange(params);
    const metric = params.metric ?? 'posts';

    const series = new Map<string, number>();
    for (
      let d = new Date(from);
      d <= to;
      d = new Date(d.getTime() + 24 * 3600_000)
    ) {
      series.set(d.toISOString().slice(0, 10), 0);
    }

    if (metric === 'reach' || metric === 'engagement' || metric === 'clicks') {
      const snaps = await this.prisma.analyticsSnapshot.findMany({
        where: { organizationId, syncedAt: { gte: from, lte: to } },
        orderBy: { syncedAt: 'asc' },
      });
      for (const s of snaps) {
        const key = s.syncedAt.toISOString().slice(0, 10);
        const val =
          metric === 'engagement'
            ? s.engagement
            : metric === 'clicks'
              ? s.clicks
              : s.reach;
        series.set(key, (series.get(key) ?? 0) + val);
      }
      if (snaps.length > 0) {
        return Array.from(series.entries()).map(([date, value]) => ({
          date,
          value,
          source: 'facebook_insights',
        }));
      }
    }

    // Fallback: real published post count per day (real internal DB count)
    const jobs = await this.prisma.publishingJob.findMany({
      where: {
        organizationId,
        status: 'PUBLISHED',
        publishedAt: { gte: from, lte: to },
      },
      select: { publishedAt: true },
    });
    for (const j of jobs) {
      if (!j.publishedAt) continue;
      const key = j.publishedAt.toISOString().slice(0, 10);
      series.set(key, (series.get(key) ?? 0) + 1);
    }
    return Array.from(series.entries()).map(([date, value]) => ({
      date,
      value,
      source: metric === 'posts' ? 'internal_posts' : 'unavailable',
    }));
  }

  /** Top content theo số liệu thực tế (snapshots hoặc lượt xuất bản) */
  async topContent(
    organizationId: string,
    params: RangeParams & { limit?: number },
  ) {
    const { from, to } = this.parseRange(params);
    const limit = Math.min(params.limit ?? 5, 20);
    const jobs = await this.prisma.publishingJob.findMany({
      where: {
        organizationId,
        status: 'PUBLISHED',
        publishedAt: { gte: from, lte: to },
      },
      select: {
        id: true,
        content: { select: { id: true, title: true, status: true } },
      },
    });
    const snaps = await this.prisma.analyticsSnapshot.findMany({
      where: { organizationId, syncedAt: { gte: from, lte: to } },
    });
    const snapByContent = new Map<
      string,
      { reach: number; engagement: number }
    >();
    for (const s of snaps) {
      if (!s.contentId) continue;
      const cur = snapByContent.get(s.contentId) ?? { reach: 0, engagement: 0 };
      cur.reach += s.reach;
      cur.engagement += s.engagement;
      snapByContent.set(s.contentId, cur);
    }

    const agg = new Map<
      string,
      {
        id: string;
        title: string;
        status: string;
        totalReach: number;
        totalEngagement: number;
        publishedCount: number;
        hasInsights: boolean;
      }
    >();
    for (const j of jobs) {
      const key = j.content.id;
      const sn = snapByContent.get(key);
      const cur = agg.get(key) ?? {
        id: j.content.id,
        title: j.content.title,
        status: j.content.status,
        totalReach: sn?.reach ?? 0,
        totalEngagement: sn?.engagement ?? 0,
        publishedCount: 0,
        hasInsights: Boolean(sn),
      };
      cur.publishedCount += 1;
      agg.set(key, cur);
    }
    return Array.from(agg.values())
      .sort(
        (a, b) =>
          b.totalReach - a.totalReach || b.publishedCount - a.publishedCount,
      )
      .slice(0, limit);
  }

  /** Tổng hợp theo channel (thực tế) */
  async byChannel(organizationId: string, params: RangeParams) {
    const { from, to } = this.parseRange(params);
    const jobs = await this.prisma.publishingJob.findMany({
      where: {
        organizationId,
        status: 'PUBLISHED',
        publishedAt: { gte: from, lte: to },
      },
      select: {
        id: true,
        channelId: true,
        channel: { select: { type: true, name: true } },
      },
    });
    const snaps = await this.prisma.analyticsSnapshot.findMany({
      where: { organizationId, syncedAt: { gte: from, lte: to } },
    });

    const agg = new Map<
      string,
      {
        channelType: string;
        totalReach: number;
        totalEngagement: number;
        publishedCount: number;
      }
    >();
    for (const j of jobs) {
      const type = j.channel.type;
      const cur = agg.get(type) ?? {
        channelType: type,
        totalReach: 0,
        totalEngagement: 0,
        publishedCount: 0,
      };
      cur.publishedCount += 1;
      agg.set(type, cur);
    }
    for (const s of snaps) {
      const cur = agg.get(s.platform);
      if (cur) {
        cur.totalReach += s.reach;
        cur.totalEngagement += s.engagement;
      }
    }
    return Array.from(agg.values());
  }

  /** Đồng bộ số liệu thật từ Facebook Graph API cho các bài đã đăng */
  async syncFacebookInsights(organizationId: string) {
    const gv = process.env['FACEBOOK_GRAPH_VERSION'] ?? 'v21.0';
    const jobs = await this.prisma.publishingJob.findMany({
      where: {
        organizationId,
        status: 'PUBLISHED',
        channel: { type: 'facebook' },
      },
      include: {
        channel: true,
        results: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      take: 30,
    });

    let synced = 0;
    const errors: string[] = [];

    for (const job of jobs) {
      const externalId = job.results[0]?.externalId;
      const cfg = (job.channel.config ?? {}) as { accessToken?: string };
      const token = cfg.accessToken ? decryptSecret(cfg.accessToken) : '';
      if (!externalId || !token || externalId.startsWith('mock-') || externalId.startsWith('local-')) {
        continue;
      }

      try {
        const res = await fetch(
          `https://graph.facebook.com/${gv}/${encodeURIComponent(externalId)}?fields=shares,comments.summary(true),reactions.summary(true)&access_token=${encodeURIComponent(token)}`,
          { signal: AbortSignal.timeout(15_000) },
        );
        const json = (await res.json()) as {
          shares?: { count?: number };
          comments?: { summary?: { total_count?: number } };
          reactions?: { summary?: { total_count?: number } };
          error?: { message?: string };
        };
        if (!res.ok || json.error) {
          errors.push(`${externalId}: ${json.error?.message ?? res.status}`);
          continue;
        }
        const reactions = json.reactions?.summary?.total_count ?? 0;
        const comments = json.comments?.summary?.total_count ?? 0;
        const shares = json.shares?.count ?? 0;
        const engagement = reactions + comments + shares;

        let reach = 0;
        let impressions = 0;
        try {
          const insRes = await fetch(
            `https://graph.facebook.com/${gv}/${encodeURIComponent(externalId)}/insights?metric=post_impressions,post_impressions_unique&access_token=${encodeURIComponent(token)}`,
            { signal: AbortSignal.timeout(10_000) },
          );
          if (insRes.ok) {
            const insJson = (await insRes.json()) as {
              data?: { name: string; values?: { value?: number }[] }[];
            };
            for (const m of insJson.data ?? []) {
              const v = m.values?.[0]?.value ?? 0;
              if (m.name === 'post_impressions') impressions = Number(v);
              if (m.name === 'post_impressions_unique') reach = Number(v);
            }
          }
        } catch {
          // Page insights permission may not be granted on all tokens
        }

        await this.prisma.analyticsSnapshot.create({
          data: {
            organizationId,
            publishingJobId: job.id,
            contentId: job.contentId,
            channelId: job.channelId,
            platform: 'facebook',
            source: 'facebook_insights',
            impressions,
            reach,
            engagement,
            reactions,
            comments,
            shares,
            raw: json as object,
          },
        });
        synced++;
      } catch (err) {
        errors.push(`${externalId}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    return {
      checkedJobs: jobs.length,
      synced,
      errors,
    };
  }

  /** Export CSV báo cáo xuất bản & analytics */
  async exportCsv(organizationId: string) {
    const jobs = await this.prisma.publishingJob.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        content: { select: { title: true, status: true } },
        channel: { select: { name: true, type: true } },
        results: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    const snaps = await this.prisma.analyticsSnapshot.findMany({
      where: { organizationId },
      orderBy: { syncedAt: 'desc' },
    });
    const snapMap = new Map<string, (typeof snaps)[0]>();
    for (const s of snaps) {
      if (s.publishingJobId && !snapMap.has(s.publishingJobId)) {
        snapMap.set(s.publishingJobId, s);
      }
    }

    const escape = (v: unknown) =>
      `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'JobId',
      'Title',
      'Channel',
      'Platform',
      'Status',
      'PublishedAt',
      'ExternalPostId',
      'Reach',
      'Engagement',
      'Reactions',
      'Comments',
      'Shares',
      'Source',
    ].join(',');
    const rows = jobs.map((j) => {
      const s = snapMap.get(j.id);
      return [
        escape(j.id),
        escape(j.content.title),
        escape(j.channel.name),
        escape(j.channel.type),
        escape(j.status),
        escape(j.publishedAt?.toISOString() ?? ''),
        escape(j.results[0]?.externalId ?? ''),
        s?.reach ?? 0,
        s?.engagement ?? 0,
        s?.reactions ?? 0,
        s?.comments ?? 0,
        s?.shares ?? 0,
        escape(s?.source ?? 'no_insights'),
      ].join(',');
    });
    return [header, ...rows].join('\n');
  }
}
