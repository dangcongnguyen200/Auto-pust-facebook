import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";

/**
 * Biến MỌI lỗi của passport-jwt (TokenExpiredError, JsonWebTokenError,
 * "No auth token", sai chữ ký, …) thành 401 thay vì 500.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard("jwt") {
  handleRequest<TUser = unknown>(
    err: unknown,
    user: TUser | false | null,
    info: { message?: string } | undefined,
    _context: ExecutionContext,
  ): TUser {
    if (err) throw err;
    if (!user) {
      throw new UnauthorizedException(
        info?.message || "Authentication required",
      );
    }
    return user;
  }
}
