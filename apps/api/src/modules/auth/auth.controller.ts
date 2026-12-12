import { Controller, Post, Body, Get, UseGuards, Req, Param, Query, Res } from "@nestjs/common";
import { Response } from "express";
import { Res as ResDecorator } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { RegisterDto, LoginDto, RefreshDto } from "./auth.dto";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { RolesGuard } from "./roles.guard";
import { Roles, CurrentUser } from "./roles.decorator";

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("register")
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register(dto);
    // Register giờ trả về PENDING — không cấp token
    return result;
  }

  @Post("login")
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const meta = {
      userAgent: (req.headers["user-agent"] as string) ?? undefined,
      ip: (req.headers["x-forwarded-for"] as string) ?? undefined,
    };
    const result = await this.authService.login(dto, meta);
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Post("refresh")
  async refresh(
    @Body() dto: RefreshDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.refresh(dto.refreshToken);
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Post("logout")
  async logout(
    @Body() dto: RefreshDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.logout(dto.refreshToken);
    res.clearCookie("refreshToken", { path: "/" });
    return result;
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() user: { userId: string }) {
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
  async approve(
    @CurrentUser() admin: { userId: string },
    @Param("id") id: string,
  ) {
    return this.authService.approveUser(admin.userId, id);
  }

  @Post("users/:id/reject")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("OWNER", "ADMIN")
  async reject(
    @CurrentUser() admin: { userId: string },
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
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/",
    });
  }
}
