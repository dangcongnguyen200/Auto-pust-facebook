import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  Req,
  Param,
  Res,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { RegisterDto, LoginDto, RefreshDto, LogoutDto } from "./auth.dto";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { RolesGuard } from "./roles.guard";
import { Roles, CurrentUser } from "./roles.decorator";

interface RequestUser {
  userId: string;
  email: string;
  role: string;
  organizationId: string;
}

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("register")
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  async register(@Body() dto: RegisterDto) {
    // Register trả về PENDING — không cấp token, chờ Admin duyệt.
    return this.authService.register(dto);
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const meta = {
      userAgent: (req.headers["user-agent"] as string) ?? undefined,
      ip: (req.headers["x-forwarded-for"] as string) ?? req.ip ?? undefined,
    };
    const result = await this.authService.login(dto, meta);
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async refresh(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Ưu tiên body (client cũ), fallback sang httpOnly cookie do login set
    // — FE dùng cookie strategy và KHÔNG gửi body refreshToken.
    const fromCookie = (req.cookies as Record<string, string> | undefined)?.[
      "refreshToken"
    ];
    const token = dto?.refreshToken || fromCookie;
    const result = await this.authService.refresh(token as string);
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  /**
   * Thu hồi phiên hiện tại. Yêu cầu access token còn hiệu lực để xác định user,
   * nhưng KHÔNG chặn nếu refresh token đã bị thu hồi trước đó (idempotent).
   */
  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async logout(
    @CurrentUser() user: RequestUser,
    @Body() dto: LogoutDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const fromCookie = (req.cookies as Record<string, string> | undefined)?.[
      "refreshToken"
    ];
    const result = await this.authService.logout(
      user.userId,
      dto?.refreshToken || fromCookie || "",
    );
    res.clearCookie("refreshToken", { path: "/" });
    return result;
  }

  /** Thu hồi mọi phiên của user (mọi thiết bị). */
  @Post("logout-all")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async logoutAll(
    @CurrentUser() user: RequestUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.logoutAll(user.userId);
    res.clearCookie("refreshToken", { path: "/" });
    return result;
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() user: RequestUser) {
    return user;
  }

  // ===== ADMIN APPROVAL =====

  @Get("pending-users")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("OWNER", "ADMIN")
  async listPending() {
    return this.authService.listPending();
  }

  @Post("users/:id/approve")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("OWNER", "ADMIN")
  async approve(@CurrentUser() admin: RequestUser, @Param("id") id: string) {
    return this.authService.approveUser(admin.userId, id);
  }

  @Post("users/:id/reject")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("OWNER", "ADMIN")
  async reject(
    @CurrentUser() admin: RequestUser,
    @Param("id") id: string,
    @Body() body: { reason?: string },
  ) {
    return this.authService.rejectUser(admin.userId, id, body?.reason);
  }

  /** Set refresh token vào httpOnly cookie để middleware Next.js đọc được */
  private setRefreshCookie(res: Response, token: string) {
    res.cookie("refreshToken", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env["NODE_ENV"] === "production",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/",
    });
  }
}
