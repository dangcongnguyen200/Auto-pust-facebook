import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Logger,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../prisma.service";
import { NotificationService } from "../notification/notification.service";
import { RegisterDto, LoginDto } from "./auth.dto";
import * as bcrypt from "bcrypt";
import * as crypto from "crypto";

/** Payload nhúng trong access token (HS256). */
export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: string;
  organizationId: string;
}

/** Payload nhúng trong refresh token. `jti` là khoá tra cứu trong DB. */
export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  type: "refresh";
}

export interface AuthTokens {
  user: {
    id: string;
    email: string;
    role: string;
    organizationId: string;
  };
  accessToken: string;
  refreshToken: string;
}

const DEFAULT_ACCESS_TTL = 15 * 60; // 15 phút (giây) — dùng khi JWT_ACCESS_TTL không hợp lệ
const DEFAULT_REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày

/**
 * Đổi chuỗi TTL kiểu "15m" / "2h" / "7d" / "900" → số giây.
 * Trả về null nếu không parse được để caller dùng mặc định.
 */
export function parseDurationToSeconds(
  value: string | undefined,
): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const match = /^(\d+)\s*(ms|s|m|h|d)$/i.exec(trimmed);
  if (!match) return null;
  const n = Number(match[1]);
  switch (match[2].toLowerCase()) {
    case "ms":
      return Math.max(1, Math.floor(n / 1000));
    case "s":
      return n;
    case "m":
      return n * 60;
    case "h":
      return n * 60 * 60;
    case "d":
      return n * 24 * 60 * 60;
    default:
      return null;
  }
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly notification: NotificationService,
    private readonly config: ConfigService,
  ) {}

  // ===== CONFIG =====

  private get accessTtlSeconds(): number {
    return (
      parseDurationToSeconds(this.config.get<string>("JWT_ACCESS_TTL")) ??
      DEFAULT_ACCESS_TTL
    );
  }

  private get refreshTtlMs(): number {
    const seconds = parseDurationToSeconds(
      this.config.get<string>("JWT_REFRESH_TTL"),
    );
    return seconds ? seconds * 1000 : DEFAULT_REFRESH_TTL_MS;
  }

  private get refreshSecret(): string {
    const secret = this.config.get<string>("JWT_REFRESH_SECRET");
    if (!secret) {
      // Không im lặng rơi về JWT_SECRET: refresh token sẽ bị chấp nhận như access token.
      throw new Error(
        "JWT_REFRESH_SECRET is required in environment variables",
      );
    }
    return secret;
  }

  // ===== HELPERS =====

  /** SHA-256 hex của token — DB không bao giờ lưu plaintext. */
  private hashToken(token: string): string {
    return crypto.createHash("sha256").update(token, "utf8").digest("hex");
  }

  /** Bỏ passwordHash trước khi trả ra ngoài. */
  private toPublicUser(user: {
    id: string;
    email: string;
    role: string;
    organizationId: string;
  }) {
    return {
      id: user.id,
      email: user.email,
      role: user.role as string,
      organizationId: user.organizationId,
    };
  }

  /**
   * Sinh cặp access + refresh token.
   * refresh = JWT ký bằng JWT_REFRESH_SECRET với `jti` ngẫu nhiên;
   * DB chỉ lưu { jti, tokenHash (sha256), expiresAt }.
   */
  private async generateTokens(
    user: { id: string; email: string; role: string; organizationId: string },
    meta: { userAgent?: string; ip?: string } | null = null,
  ): Promise<AuthTokens> {
    const accessToken = this.jwtService.sign(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
      } satisfies AccessTokenPayload,
      { expiresIn: this.accessTtlSeconds },
    );

    const jti = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + this.refreshTtlMs);
    const refreshToken = this.jwtService.sign(
      { sub: user.id, jti, type: "refresh" } satisfies RefreshTokenPayload,
      {
        secret: this.refreshSecret,
        expiresIn: Math.floor(this.refreshTtlMs / 1000),
      },
    );

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        jti,
        tokenHash: this.hashToken(refreshToken),
        expiresAt,
        userAgent: meta?.userAgent ?? null,
        ipAddress: meta?.ip ?? null,
      },
    });

    await this.purgeExpiredTokens(user.id);

    return {
      user: this.toPublicUser(user),
      accessToken,
      refreshToken,
    };
  }

  /** Dọn phiên đã hết hạn của user (best-effort, không chặn login). */
  private async purgeExpiredTokens(userId: string): Promise<void> {
    try {
      await this.prisma.refreshToken.deleteMany({
        where: { userId, expiresAt: { lt: new Date() } },
      });
    } catch (error) {
      this.logger.warn(
        `Không dọn được refresh token hết hạn: ${String(error)}`,
      );
    }
  }

  // ===== ĐĂNG KÝ =====

  /** Đăng ký: tạo Organization + User (OWNER) ở trạng thái PENDING — chờ Admin duyệt */
  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) throw new ConflictException("Email đã tồn tại");

    const pwHash = await bcrypt.hash(dto.password, 10);
    const org = await this.prisma.organization.create({
      data: { name: dto.organizationName },
    });
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash: pwHash,
        role: "OWNER",
        status: "PENDING",
        organizationId: org.id,
      },
    });
    this.logger.log(
      `📝 New registration PENDING: ${dto.email} (user=${user.id})`,
    );

    // Thông báo cho admin (nếu cấu hình)
    const adminEmail = this.config.get<string>("ADMIN_APPROVAL_EMAIL");
    if (adminEmail) {
      await this.notification.sendMail(
        adminEmail,
        "Có tài khoản mới chờ duyệt",
        `<p>Tài khoản <b>${dto.email}</b> (${dto.organizationName}) vừa đăng ký và đang chờ duyệt.</p>`,
      );
    }

    // Register KHÔNG cấp token — tài khoản còn PENDING, phải chờ Admin duyệt.
    return {
      message:
        "Đăng ký thành công. Tài khoản đang chờ quản trị viên duyệt (PENDING). Bạn sẽ nhận được email khi được kích hoạt.",
      status: "PENDING",
      user: { id: user.id, email: user.email, status: user.status },
    };
  }

  // ===== ĐĂNG NHẬP =====

  /**
   * Đăng nhập. Email không tồn tại và sai mật khẩu trả về CÙNG một message
   * để không tiết lộ email nào đã đăng ký (user enumeration).
   */
  async login(
    credentials: LoginDto | { email: string; password: string },
    meta?: { userAgent?: string; ip?: string },
  ): Promise<AuthTokens> {
    const user = await this.prisma.user.findUnique({
      where: { email: credentials.email },
    });
    if (!user) {
      // Vẫn chạy bcrypt để thời gian phản hồi không lộ email có tồn tại hay không.
      await bcrypt
        .compare(
          credentials.password,
          "$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin",
        )
        .catch(() => false);
      throw new UnauthorizedException("Sai email hoặc mật khẩu");
    }

    const valid = await bcrypt.compare(credentials.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException("Sai email hoặc mật khẩu");

    if (user.status === "PENDING") {
      throw new ForbiddenException(
        "Tài khoản của bạn đang chờ quản trị viên duyệt. Vui lòng thử lại sau.",
      );
    }
    if (user.status === "REJECTED") {
      throw new ForbiddenException(
        "Tài khoản của bạn đã bị từ chối." +
          (user.rejectedReason ? ` Lý do: ${user.rejectedReason}` : ""),
      );
    }
    if (user.status !== "ACTIVE") {
      throw new ForbiddenException("Tài khoản chưa được kích hoạt");
    }

    return this.generateTokens(user, meta ?? null);
  }

  // ===== LÀM MỚI TOKEN =====

  /** Rotate refresh token: verify → tra theo jti+hash → xoá cũ → cấp cặp mới. */
  async refresh(refreshToken: string): Promise<AuthTokens> {
    const payload = this.verifyRefreshJwt(refreshToken);
    const tokenHash = this.hashToken(refreshToken);

    const record = await this.prisma.refreshToken.findFirst({
      where: { jti: payload.jti, tokenHash },
      include: { user: true },
    });
    if (!record) {
      // Không tồn tại, hoặc đã bị rotate/revoke → coi như token bị thu hồi.
      throw new UnauthorizedException(
        "Refresh token không hợp lệ hoặc đã bị thu hồi",
      );
    }

    if (record.revokedAt) {
      // Token đã rotate nhưng bị dùng lại → dấu hiệu bị đánh cắp. Thu hồi toàn bộ phiên.
      await this.prisma.refreshToken.deleteMany({
        where: { userId: record.userId },
      });
      this.logger.warn(
        `⚠️ Refresh token đã revoke bị dùng lại (user=${record.userId}) → đã thu hồi mọi phiên`,
      );
      throw new UnauthorizedException("Refresh token đã bị thu hồi");
    }

    if (record.expiresAt.getTime() <= Date.now()) {
      await this.prisma.refreshToken
        .delete({ where: { id: record.id } })
        .catch(() => {});
      throw new UnauthorizedException("Refresh token đã hết hạn");
    }

    const user = record.user;
    if (user.status !== "ACTIVE") {
      await this.prisma.refreshToken
        .delete({ where: { id: record.id } })
        .catch(() => {});
      throw new UnauthorizedException("Tài khoản không còn hoạt động");
    }

    // Rotation: xoá bản ghi cũ rồi cấp cặp token mới.
    await this.prisma.refreshToken.delete({ where: { id: record.id } });

    return this.generateTokens(user, {
      userAgent: record.userAgent ?? undefined,
      ip: record.ipAddress ?? undefined,
    });
  }

  /** Verify chữ ký + hạn của refresh JWT. Mọi lỗi → 401, không bao giờ 500. */
  private verifyRefreshJwt(refreshToken: string): RefreshTokenPayload {
    if (!refreshToken || typeof refreshToken !== "string") {
      throw new UnauthorizedException("Refresh token không hợp lệ");
    }
    let payload: RefreshTokenPayload;
    try {
      payload = this.jwtService.verify<RefreshTokenPayload>(refreshToken, {
        secret: this.refreshSecret,
        algorithms: ["HS256"],
      });
    } catch {
      throw new UnauthorizedException(
        "Refresh token không hợp lệ hoặc đã hết hạn",
      );
    }
    if (
      !payload ||
      payload.type !== "refresh" ||
      !payload.jti ||
      !payload.sub
    ) {
      throw new UnauthorizedException("Refresh token không hợp lệ");
    }
    return payload;
  }

  // ===== ĐĂNG XUẤT =====

  /**
   * Thu hồi MỘT phiên. Idempotent: gọi nhiều lần / token lạ đều trả success.
   * userId ràng buộc để token của user khác không bị đụng tới.
   */
  async logout(
    userId: string,
    refreshToken: string,
  ): Promise<{ success: boolean }> {
    if (!refreshToken) return { success: true };

    const tokenHash = this.hashToken(refreshToken);
    let jti: string | null = null;
    try {
      // Token có thể đã hết hạn — vẫn phải xoá được dòng tương ứng.
      const decoded = this.jwtService.verify<RefreshTokenPayload>(
        refreshToken,
        {
          secret: this.refreshSecret,
          algorithms: ["HS256"],
          ignoreExpiration: true,
        },
      );
      jti = decoded?.jti ?? null;
    } catch {
      jti = null;
    }

    const result = await this.prisma.refreshToken.deleteMany({
      where: {
        userId,
        OR: [
          ...(jti ? [{ jti }] : []),
          { tokenHash },
          // Phiên legacy (tạo trước GĐ2) lưu plaintext trong cột `token`.
          { token: refreshToken },
        ],
      },
    });

    if (result.count === 0) {
      this.logger.debug(
        `Logout: không tìm thấy phiên cho user=${userId} (idempotent)`,
      );
    }
    return { success: true };
  }

  /** Thu hồi TẤT CẢ phiên của user (mọi thiết bị). */
  async logoutAll(userId: string): Promise<{ success: boolean }> {
    const result = await this.prisma.refreshToken.deleteMany({
      where: { userId },
    });
    this.logger.log(
      `🔒 Logout-all user=${userId}: thu hồi ${result.count} phiên`,
    );
    return { success: true };
  }

  // ===== VALIDATE (JWT strategy dùng) =====

  /** Trả user nếu tồn tại và ACTIVE, ngược lại null → strategy trả 401. */
  async validateUser(userId: string) {
    if (!userId) return null;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        organizationId: true,
        status: true,
      },
    });
    if (!user || user.status !== "ACTIVE") return null;
    return user;
  }

  // ===== ADMIN DUYỆT TÀI KHOẢN =====

  /** Danh sách user chờ duyệt */
  async listPending() {
    return this.prisma.user.findMany({
      where: { status: "PENDING" },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        organization: { select: { name: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  /** Admin duyệt tài khoản: PENDING → ACTIVE + gửi email thông báo */
  async approveUser(adminUserId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException("Không tìm thấy user");
    if (user.status === "ACTIVE") {
      throw new BadRequestException("User đã được kích hoạt trước đó");
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        status: "ACTIVE",
        approvedAt: new Date(),
        approvedBy: adminUserId,
        rejectedReason: null,
      },
    });
    this.logger.log(
      `✅ User ${userId} (${user.email}) APPROVED by ${adminUserId}`,
    );
    await this.notification.accountApproved(user.email);
    return {
      success: true,
      user: { id: updated.id, email: updated.email, status: updated.status },
    };
  }

  /** Admin từ chối tài khoản: PENDING → REJECTED + gửi email lý do */
  async rejectUser(adminUserId: string, userId: string, reason?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException("Không tìm thấy user");
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        status: "REJECTED",
        approvedBy: adminUserId,
        rejectedReason: reason ?? null,
      },
    });
    this.logger.log(
      `❌ User ${userId} (${user.email}) REJECTED by ${adminUserId}: ${reason ?? "-"}`,
    );
    await this.notification.accountRejected(user.email, reason);
    return {
      success: true,
      user: { id: updated.id, email: updated.email, status: updated.status },
    };
  }
}
