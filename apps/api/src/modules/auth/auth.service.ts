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
import { PrismaService } from "../../prisma.service";
import { NotificationService } from "../notification/notification.service";
import { RegisterDto, LoginDto } from "./auth.dto";
import * as bcrypt from "bcrypt";
import * as crypto from "crypto";

const ACCESS_TTL_SECONDS = 15 * 60; // 15 phút
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày

export interface AuthUserPayload {
  userId: string;
  email: string;
  role: string;
  organizationId: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly notification: NotificationService,
  ) {}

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
    this.logger.log(`📝 New registration PENDING: ${dto.email} (user=${user.id})`);

    // Thông báo cho admin (nếu cấu hình)
    const adminEmail = process.env.ADMIN_APPROVAL_EMAIL;
    if (adminEmail) {
      await this.notification.sendMail(
        adminEmail,
        "Có tài khoản mới chờ duyệt",
        `<p>Tài khoản <b>${dto.email}</b> (${dto.organizationName}) vừa đăng ký và đang chờ duyệt.</p>`,
      );
    }

    return {
      message:
        "Đăng ký thành công. Tài khoản đang chờ quản trị viên duyệt (PENDING). Bạn sẽ nhận được email khi được kích hoạt.",
      status: "PENDING",
      user: { id: user.id, email: user.email, status: user.status },
    };
  }

  /** Đăng nhập: verify password, cấp access + refresh token */
  async login(dto: LoginDto, meta?: { userAgent?: string; ip?: string }) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (!user) throw new UnauthorizedException("Sai email hoặc mật khẩu");
    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException("Sai email hoặc mật khẩu");

    // Chặn user chưa được duyệt / bị từ chối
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

    return this.issueTokens(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
      },
      meta ?? null,
    );
  }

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
    this.logger.log(`✅ User ${userId} (${user.email}) APPROVED by ${adminUserId}`);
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

  /** Refresh: verify refresh token trong DB, revoke cũ và cấp cặp token mới (rotation) */
  async refresh(refreshToken: string) {
    const record = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });
    if (!record || record.revokedAt || record.expiresAt < new Date()) {
      throw new ForbiddenException(
        "Refresh token không hợp lệ hoặc đã hết hạn",
      );
    }
    const user = record.user;
    // Rotation: revoke token cũ
    await this.prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date() },
    });
    return this.issueTokens(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
      },
      null,
    );
  }

  /** Logout: revoke refresh token */
  async logout(refreshToken: string) {
    await this.prisma.refreshToken.updateMany({
      where: { token: refreshToken, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { success: true };
  }

  /** Cấp access token (15m) + refresh token (7d, lưu DB) */
  private async issueTokens(
    payload: AuthUserPayload,
    meta: { userAgent?: string; ip?: string } | null,
  ) {
    const accessToken = this.jwtService.sign(
      {
        sub: payload.userId,
        email: payload.email,
        role: payload.role,
        organizationId: payload.organizationId,
      },
      { expiresIn: ACCESS_TTL_SECONDS },
    );
    const refreshToken = crypto.randomBytes(48).toString("hex");
    await this.prisma.refreshToken.create({
      data: {
        userId: payload.userId,
        token: refreshToken,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        userAgent: meta?.userAgent,
        ipAddress: meta?.ip,
      },
    });
    return {
      user: {
        id: payload.userId,
        email: payload.email,
        role: payload.role,
        organizationId: payload.organizationId,
      },
      accessToken,
      refreshToken,
    };
  }
}
