import {
  Injectable,
  ForbiddenException,
  Logger,
} from "@nestjs/common";
import type { Request, Response, NextFunction } from "express";
import { randomUUID } from "crypto";

@Injectable()
export class CsrfMiddleware {
  private readonly logger = new Logger(CsrfMiddleware.name);

  use(req: Request, res: Response, next: NextFunction) {
    // Bỏ qua các route public (authentication, registration)
    if (req.path.startsWith("/auth/login") || req.path.startsWith("/auth/register")) {
      return next();
    }

    // Bỏ qua refresh endpoint (chưa có csrf cookie)
    if (req.path.startsWith("/auth/refresh")) {
      return next();
    }

    // Cấp CSRF cookie nếu chưa có (trước đây không nơi nào set cookie này
    // nên mọi POST từ web đều bị 403 "Thiếu token CSRF").
    // httpOnly=false để web đọc được và gửi lại qua header X-CSRF-Token.
    if (!req.cookies["csrfToken"]) {
      res.cookie("csrfToken", randomUUID(), {
        httpOnly: false,
        sameSite: "lax",
        path: "/",
      });
    }

    // Kiểm tra header X-CSRF-Token
    const csrfTokenFromHeader = req.headers["x-csrf-token"] as string;
    const csrfTokenFromCookie = req.cookies["csrfToken"];

    // Nếu không có csrf cookie và không có header → 403 cho các request state-changing
    if (!csrfTokenFromCookie && !csrfTokenFromHeader) {
      if (
        req.method === "POST" ||
        req.method === "PUT" ||
        req.method === "PATCH" ||
        req.method === "DELETE"
      ) {
        this.logger.warn(
          `CSRF token missing for ${req.method} ${req.path}`,
        );
        return res.status(403).json({
          message: "Yêu cầu bị từ chối: Thiếu token CSRF",
        });
      }
    }

    // So sánh token cookie với header
    if (csrfTokenFromCookie && csrfTokenFromHeader) {
      if (csrfTokenFromCookie !== csrfTokenFromHeader) {
        this.logger.warn(
          `CSRF token mismatch for ${req.method} ${req.path}`,
        );
        return res.status(403).json({
          message: "Yêu cầu bị từ chối: Token CSRF không khớp",
        });
      }
    }

    next();
  }
}