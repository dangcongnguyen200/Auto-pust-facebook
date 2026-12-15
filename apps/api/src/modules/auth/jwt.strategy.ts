import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { AuthService, AccessTokenPayload } from "./auth.service";

/**
 * Strategy cho access token.
 * Mọi lỗi (hết hạn, sai chữ ký, payload hỏng, user bị xoá/khoá) đều ném 401 —
 * không case nào được phép thành 500.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
  constructor(
    private readonly authService: AuthService,
    config: ConfigService,
  ) {
    const secret = config.get<string>("JWT_SECRET");
    if (!secret) {
      // Fail-fast lúc khởi động thay vì lặng lẽ dùng secret mặc định.
      throw new Error("JWT_SECRET is required in environment variables");
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
      algorithms: ["HS256"],
    });
  }

  async validate(payload: AccessTokenPayload) {
    if (!payload || typeof payload !== "object" || !payload.sub) {
      throw new UnauthorizedException("Invalid token payload");
    }

    const user = await this.authService.validateUser(payload.sub);
    if (!user) {
      throw new UnauthorizedException("User not found or inactive");
    }

    return {
      userId: user.id,
      email: user.email,
      role: user.role as string,
      organizationId: user.organizationId,
    };
  }
}
