import {
  Injectable,
  ForbiddenException,
  UnauthorizedException,
  HttpException,
  HttpStatus,
  BadRequestException,
  Logger,
} from "@nestjs/common";

export interface FacebookChannelConfig {
  pageId: string;
  accessToken: string;
  apiVersion?: string;
}

export interface FacebookVerifyResult {
  ok: boolean;
  scopes: string[];
  missing: string[];
}

export interface FacebookPublishResult {
  success: boolean;
  postId?: string;
  url?: string;
  error?: string;
}

@Injectable()
export class FacebookAdapter {
  private readonly logger = new Logger(FacebookAdapter.name);
  private readonly defaultApiVersion = "v21.0";

  constructor(
    private readonly config: FacebookChannelConfig,
  ) {}

  private get apiVersion(): string {
    return this.config.apiVersion ?? this.defaultApiVersion;
  }

  private get baseUrl(): string {
    return `https://graph.facebook.com/${this.apiVersion}`;
  }

  private maskToken(token: string): string {
    if (!token) return "";
    return token.length > 4 ? `***${token.slice(-4)}` : "****";
  }

  async verifyPermissions(): Promise<FacebookVerifyResult> {
    const requiredScopes = [
      "pages_manage_posts",
      "pages_read_engagement",
    ];

    try {
      const res = await fetch(
        `${this.baseUrl}/me/permissions?access_token=${encodeURIComponent(
          this.config.accessToken,
        )}`,
        { signal: AbortSignal.timeout(15000) },
      );

      if (!res.ok) {
        this.logger.warn(
          `Facebook permissions check failed: HTTP ${res.status}`,
        );
        return {
          ok: false,
          scopes: [],
          missing: [...requiredScopes],
        };
      }

      const json = (await res.json()) as {
        data?: Array<{ permission: string; status: string }>;
      };

      const grantedScopes = (json.data ?? [])
        .filter((p) => p.status === "granted")
        .map((p) => p.permission);

      const missing = requiredScopes.filter((s) => !grantedScopes.includes(s));

      this.logger.log(
        `Facebook permission check: ${grantedScopes.length} granted, ${missing.length} missing (token: ${this.maskToken(this.config.accessToken)})`,
      );

      return {
        ok: missing.length === 0,
        scopes: grantedScopes,
        missing,
      };
    } catch (err) {
      this.logger.error("Facebook permissions check error", err);
      return {
        ok: false,
        scopes: [],
        missing: [...requiredScopes],
      };
    }
  }

  async publishText(content: string): Promise<FacebookPublishResult> {
    try {
      const res = await fetch(
        `${this.baseUrl}/${this.config.pageId}/feed`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: content,
            access_token: this.config.accessToken,
          }),
          signal: AbortSignal.timeout(30000),
        },
      );

      return await this.handlePublishResponse(res);
    } catch (err: any) {
      this.logger.error("Facebook publishText error", err);
      return {
        success: false,
        error: err.message ?? "Publish text failed",
      };
    }
  }

  async publishImage(
    content: string,
    imageUrl: string,
  ): Promise<FacebookPublishResult> {
    try {
      const res = await fetch(
        `${this.baseUrl}/${this.config.pageId}/photos`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            caption: content,
            url: imageUrl,
            published: true,
            access_token: this.config.accessToken,
          }),
          signal: AbortSignal.timeout(30000),
        },
      );

      return await this.handlePublishResponse(res);
    } catch (err: any) {
      this.logger.error("Facebook publishImage error", err);
      return {
        success: false,
        error: err.message ?? "Publish image failed",
      };
    }
  }

  async publishVideo(
    content: string,
    videoUrl: string,
  ): Promise<FacebookPublishResult> {
    try {
      const res = await fetch(
        `${this.baseUrl}/${this.config.pageId}/videos`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            description: content,
            file_url: videoUrl,
            published: true,
            access_token: this.config.accessToken,
          }),
          signal: AbortSignal.timeout(60000),
        },
      );

      return await this.handlePublishResponse(res);
    } catch (err: any) {
      this.logger.error("Facebook publishVideo error", err);
      return {
        success: false,
        error: err.message ?? "Publish video failed",
      };
    }
  }

  private async handlePublishResponse(
    res: Response,
  ): Promise<FacebookPublishResult> {
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {
        error?: {
          message?: string;
          code?: number;
          type?: string;
          error_subcode?: number;
        };
      };

      const err = body.error ?? {};
      const status = res.status;

      this.logger.warn(
        `Facebook Graph API error: HTTP ${status}, code ${err.code}, message: ${err.message}`,
      );

      if (status === 401) {
        throw new UnauthorizedException(
          "Facebook access token invalid or expired",
        );
      }
      if (status === 403) {
        throw new ForbiddenException(
          `Facebook permission denied: ${err.message ?? "Insufficient permissions"}`,
        );
      }
      if (status === 429) {
        throw new HttpException(
          "Facebook API rate limit exceeded",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      return {
        success: false,
        error: err.message ?? `Facebook API error: HTTP ${status}`,
      };
    }

    const json = (await res.json()) as {
      id?: string;
      error?: { message?: string };
    };

    if (json.error) {
      return {
        success: false,
        error: json.error.message,
      };
    }

    const postId = json.id;
    const url = postId ? `https://facebook.com/${postId}` : undefined;

    return {
      success: true,
      postId,
      url,
    };
  }
}

/**
 * Build a FacebookAdapter from a publishing channel config stored in DB.
 * Expects channel.config to contain { pageId, accessToken, apiVersion? }.
 */
export function buildFacebookAdapterFromChannel(
  channelConfig: Record<string, unknown>,
): FacebookAdapter {
  const pageId = channelConfig["pageId"] as string;
  const accessToken = channelConfig["accessToken"] as string;
  const apiVersion = (channelConfig["apiVersion"] as string) ?? undefined;

  if (!pageId) {
    throw new BadRequestException(
      "Facebook channel configuration missing pageId",
    );
  }
  if (!accessToken) {
    throw new BadRequestException(
      "Facebook channel configuration missing accessToken",
    );
  }

  return new FacebookAdapter({
    pageId,
    accessToken,
    apiVersion,
  });
}