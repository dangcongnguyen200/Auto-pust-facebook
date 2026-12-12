import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { PrismaService } from '../../prisma.service';

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(private readonly prisma: PrismaService) {}

  private transporter() {
    const host = process.env['SMTP_HOST'];
    if (!host) return null;
    return nodemailer.createTransport({
      host,
      port: Number(process.env['SMTP_PORT'] ?? 587),
      secure: Number(process.env['SMTP_PORT']) === 465,
      auth: process.env['SMTP_USER']
        ? { user: process.env['SMTP_USER'], pass: process.env['SMTP_PASS'] }
        : undefined,
    });
  }

  async createInApp(params: {
    organizationId: string;
    userId?: string;
    type: string;
    title: string;
    message: string;
    resourceType?: string;
    resourceId?: string;
  }) {
    try {
      return await this.prisma.notification.create({
        data: {
          organizationId: params.organizationId,
          userId: params.userId ?? null,
          type: params.type,
          title: params.title,
          message: params.message,
          resourceType: params.resourceType ?? null,
          resourceId: params.resourceId ?? null,
        },
      });
    } catch (err) {
      this.logger.warn(`Failed to create in-app notification: ${err}`);
      return null;
    }
  }

  async list(
    organizationId: string,
    params: { page?: number; limit?: number; unreadOnly?: boolean },
  ) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 30, 1), 100);
    const where: Record<string, unknown> = { organizationId };
    if (params.unreadOnly) where['read'] = false;

    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { organizationId, read: false } }),
    ]);

    return { items, total, unreadCount, page, limit };
  }

  async unreadCount(organizationId: string) {
    const count = await this.prisma.notification.count({
      where: { organizationId, read: false },
    });
    return { count };
  }

  async markRead(organizationId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, organizationId },
      data: { read: true },
    });
    return { success: true };
  }

  async markAllRead(organizationId: string) {
    await this.prisma.notification.updateMany({
      where: { organizationId, read: false },
      data: { read: true },
    });
    return { success: true };
  }

  async sendMail(to: string, subject: string, html: string) {
    const t = this.transporter();
    if (!t) {
      this.logger.log(`[MAIL:dev] to=${to} subject="${subject}"`);
      return { sent: false, reason: 'SMTP not configured' };
    }
    try {
      await t.sendMail({ from: process.env['SMTP_FROM'], to, subject, html });
      this.logger.log(`📧 Email sent to ${to}: ${subject}`);
      return { sent: true };
    } catch (err) {
      this.logger.error(`Email send failed to ${to}: ${err}`);
      return { sent: false, reason: String(err) };
    }
  }

  accountApproved(to: string) {
    return this.sendMail(
      to,
      'Tài khoản AMA của bạn đã được duyệt ✅',
      `<p>Xin chào,</p><p>Tài khoản <b>${to}</b> của bạn đã được quản trị viên <b>duyệt</b>. Bạn có thể đăng nhập ngay bây giờ.</p><p>— AMA Publishing Enterprise</p>`,
    );
  }

  accountRejected(to: string, reason?: string) {
    return this.sendMail(
      to,
      'Tài khoản AMA của bạn bị từ chối ❌',
      `<p>Xin chào,</p><p>Rất tiếc, tài khoản <b>${to}</b> của bạn đã bị <b>từ chối</b>.</p>${reason ? `<p>Lý do: ${reason}</p>` : ''}<p>— AMA Publishing Enterprise</p>`,
    );
  }
}
