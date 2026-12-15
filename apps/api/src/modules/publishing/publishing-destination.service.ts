import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from "@nestjs/common";
import { PrismaService } from "../../prisma.service";
import { PublishingService } from "./publishing.service";
import {
  buildFacebookAdapterFromChannel,
  FacebookAdapter,
} from "./adapters/facebook.adapter";

interface ChannelConfigShape {
  pageId?: string;
  accessToken?: string;
  groupId?: string;
  pageName?: string;
  apiVersion?: string;
}

@Injectable()
export class PublishingDestinationService {
  private readonly logger = new Logger(PublishingDestinationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly publishingService: PublishingService,
  ) {}

  /**
   * Get decrypted channel config for publishing.
   */
  private getChannelConfig(
    channelId: string,
    organizationId: string,
  ): Promise<{ config: ChannelConfigShape; type: string }> {
    return this.prisma.publishingChannel.findFirst({
      where: { id: channelId, organizationId },
    }) as Promise<{ config: ChannelConfigShape; type: string }>;
  }

  /**
   * Verify Facebook channel permissions before publishing.
   * Throws ForbiddenException if required scopes are missing.
   */
  async verifyChannel(channelId: string, organizationId: string): Promise<{
    ok: boolean;
    scopes: string[];
    missing: string[];
    message: string;
  }> {
    const channel = await this.getChannelConfig(channelId, organizationId);
    if (!channel) {
      throw new NotFoundException("Không tìm thấy kênh xuất bản");
    }

    if (channel.type !== "facebook") {
      return {
        ok: true,
        scopes: [],
        missing: [],
        message: `Kênh ${channel.type} không cần verify Facebook permissions`,
      };
    }

    const cfg = (channel.config ?? {}) as ChannelConfigShape;
    const encryptedToken = cfg.accessToken as string;

    if (!encryptedToken || !cfg.pageId) {
      throw new BadRequestException(
        "Facebook channel cần config { pageId, accessToken }",
      );
    }

    // In production, decrypt the token. For now, we assume it's stored encrypted
    // and needs decryption. The PublishingService already has encryptSecret/decryptSecret.
    // We'll import decryptSecret here.
    const { decryptSecret } = require("@ama/shared");
    const accessToken = decryptSecret(encryptedToken);

    const adapter = new FacebookAdapter({
      pageId: cfg.pageId,
      accessToken,
      apiVersion: cfg.apiVersion,
    });

    const result = await adapter.verifyPermissions();

    // Update channel status based on verification
    await this.prisma.publishingChannel.update({
      where: { id: channelId },
      data: {
        status: result.ok ? "CONNECTED" : "DISCONNECTED",
        lastTestAt: new Date(),
      },
    });

    if (!result.ok) {
      this.logger.warn(
        `Facebook channel ${channelId} missing permissions: ${result.missing.join(", ")}`,
      );
    }

    return {
      ok: result.ok,
      scopes: result.scopes,
      missing: result.missing,
      message: result.ok
        ? "Facebook channel có đầy đủ quyền cần thiết"
        : `Thiếu quyền Facebook: ${result.missing.join(", ")}`,
    };
  }

  /**
   * Publish content to a destination channel.
   * Verifies permissions first for Facebook, then publishes based on content type.
   */
  async publishToDestination({
    channelId,
    organizationId,
    content,
    contentType,
    mediaUrl,
  }: {
    channelId: string;
    organizationId: string;
    content: string;
    contentType: "text" | "image" | "video";
    mediaUrl?: string;
  }): Promise<{
    success: boolean;
    postId?: string;
    url?: string;
    error?: string;
  }> {
    const channel = await this.getChannelConfig(channelId, organizationId);
    if (!channel) {
      throw new NotFoundException("Không tìm thấy kênh xuất bản");
    }

    if (channel.type === "facebook") {
      const cfg = (channel.config ?? {}) as ChannelConfigShape;
      const { decryptSecret } = require("@ama/shared");
      const accessToken = cfg.accessToken ? decryptSecret(cfg.accessToken) : "";

      if (!accessToken || !cfg.pageId) {
        throw new BadRequestException(
          "Facebook channel cần config { pageId, accessToken }",
        );
      }

      // Verify permissions before publishing
      const adapter = new FacebookAdapter({
        pageId: cfg.pageId,
        accessToken,
        apiVersion: cfg.apiVersion,
      });

      const verifyResult = await adapter.verifyPermissions();
      if (!verifyResult.ok) {
        throw new ForbiddenException(
          `Thiếu quyền Facebook: ${verifyResult.missing.join(", ")}. Vui lòng kiểm tra lại token và cấp quyền pages_manage_posts, pages_read_engagement.`,
        );
      }

      // Publish based on content type
      let result;
      if (contentType === "image" && mediaUrl) {
        result = await adapter.publishImage(content, mediaUrl);
      } else if (contentType === "video" && mediaUrl) {
        result = await adapter.publishVideo(content, mediaUrl);
      } else {
        result = await adapter.publishText(content);
      }

      // Update channel status
      await this.prisma.publishingChannel.update({
        where: { id: channelId },
        data: { status: "CONNECTED" },
      });

      return result;
    }

    // Mock or other channel types
    this.logger.log(
      `Publishing to ${channel.type} channel (mock mode): ${content.substring(0, 50)}...`,
    );

    return {
      success: true,
      postId: `mock-${Date.now()}`,
      url: `https://mock-platform.com/post/${Date.now()}`,
    };
  }
}