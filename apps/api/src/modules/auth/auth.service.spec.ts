import { UnauthorizedException, ForbiddenException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import * as crypto from "crypto";
import { AuthService } from "./auth.service";
import type { PrismaService } from "../../prisma.service";
import type { NotificationService } from "../notification/notification.service";

const JWT_SECRET = "test-access-secret-0123456789abcdef0123456789abcdef";
const REFRESH_SECRET = "test-refresh-secret-0123456789abcdef0123456789abcdef";

const sha256 = (v: string) =>
  crypto.createHash("sha256").update(v, "utf8").digest("hex");

interface Row {
  id: string;
  userId: string;
  jti: string | null;
  tokenHash: string | null;
  token: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: Date;
}

/**
 * Mock PrismaService.refreshToken.
 * `match` tái hiện đúng ngữ nghĩa Prisma: AND các key cấp cao nhất, `OR` là một nhánh con.
 */
function makeRefreshTokenTable() {
  let rows: Row[] = [];
  let seq = 0;

  const match = (row: Row, where: Record<string, unknown>): boolean =>
    Object.entries(where).every(([key, value]) => {
      if (key === "OR") {
        const branches = value as Record<string, unknown>[];
        return branches.some((branch) => match(row, branch));
      }
      if (key === "expiresAt" && value && typeof value === "object" && "lt" in value) {
        return row.expiresAt.getTime() < (value as { lt: Date }).lt.getTime();
      }
      return (row as unknown as Record<string, unknown>)[key] === value;
    });

  return {
    create: async ({ data }: { data: Partial<Row> }) => {
      if (data.tokenHash && rows.some((r) => r.tokenHash === data.tokenHash)) {
        throw Object.assign(new Error("Unique constraint failed on tokenHash"), {
          code: "P2002",
        });
      }
      const row: Row = {
        id: `rt-${++seq}`,
        userId: data.userId as string,
        jti: data.jti ?? null,
        tokenHash: data.tokenHash ?? null,
        token: data.token ?? null,
        expiresAt: data.expiresAt as Date,
        revokedAt: null,
        userAgent: data.userAgent ?? null,
        ipAddress: data.ipAddress ?? null,
        createdAt: new Date(),
      };
      rows.push(row);
      return row;
    },
    findFirst: async (_args?: unknown) => null as unknown,
    findUnique: async ({ where }: { where: Record<string, unknown> }) =>
      rows.find((r) => match(r, where)) ?? null,
    delete: async ({ where }: { where: Record<string, unknown> }) => {
      const idx = rows.findIndex((r) => match(r, where));
      if (idx < 0) throw Object.assign(new Error("Record not found"), { code: "P2025" });
      return rows.splice(idx, 1)[0];
    },
    deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
      const before = rows.length;
      rows = rows.filter((r) => !match(r, where));
      return { count: before - rows.length };
    },
    update: async (_args?: unknown) => undefined,
    updateMany: async (_args?: unknown) => ({ count: 0 }),
    get rows() {
      return rows;
    },
  };
}

const activeUser = {
  id: "user-1",
  email: "admin@ama.local",
  role: "OWNER",
  organizationId: "org-1",
  status: "ACTIVE" as "ACTIVE" | "PENDING" | "REJECTED",
  passwordHash: "$2b$10$placeholder",
};

describe("AuthService (GD2)", () => {
  let prisma: {
    user: { findUnique: jest.Mock };
    refreshToken: ReturnType<typeof makeRefreshTokenTable>;
  };
  let jwt: JwtService;
  let service: AuthService;

  const config = {
    get: (key: string): string | undefined =>
      ({
        JWT_SECRET,
        JWT_REFRESH_SECRET: REFRESH_SECRET,
        JWT_ACCESS_TTL: "15m",
        JWT_REFRESH_TTL: "7d",
      })[key],
  } as unknown as ConfigService;

  const notification = {
    sendMail: jest.fn(),
    accountApproved: jest.fn(),
    accountRejected: jest.fn(),
  } as unknown as NotificationService;

  /** findFirst phai tra kem `user` giong Prisma include:{user:true}. */
  function wireRefreshLookup(user: typeof activeUser | null) {
    prisma.refreshToken.findFirst = async ({
      where,
    }: {
      where: Record<string, unknown>;
    }) => {
      const found = prisma.refreshToken.rows.find(
        (r) => r.jti === where["jti"] && r.tokenHash === where["tokenHash"],
      );
      return found ? { ...found, user } : null;
    };
  }

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn() },
      refreshToken: makeRefreshTokenTable(),
    };
    wireRefreshLookup(activeUser);
    jwt = new JwtService({ secret: JWT_SECRET, signOptions: { expiresIn: 900 } });
    service = new AuthService(
      prisma as unknown as PrismaService,
      jwt,
      notification,
      config,
    );
  });

  async function givenUser(overrides: Partial<typeof activeUser> = {}) {
    const bcrypt = await import("bcrypt");
    const passwordHash = await bcrypt.hash("Admin@123", 10);
    prisma.user.findUnique.mockResolvedValue({ ...activeUser, passwordHash, ...overrides });
  }

  async function loginOnce() {
    await givenUser();
    return service.login({ email: "admin@ama.local", password: "Admin@123" });
  }

  // ===== LOGIN =====
  describe("login", () => {
    it("sai mat khau -> UnauthorizedException, khong cap token", async () => {
      await givenUser();
      await expect(
        service.login({ email: "admin@ama.local", password: "Wrong@1234" }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(prisma.refreshToken.rows).toHaveLength(0);
    });

    it("email khong ton tai -> cung message (chong user enumeration)", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      const error = await service
        .login({ email: "ghost@ama.local", password: "Admin@123" })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(UnauthorizedException);
      expect((error as UnauthorizedException).message).toBe("Sai email hoặc mật khẩu");
    });

    it("user PENDING -> ForbiddenException", async () => {
      await givenUser({ status: "PENDING" });
      await expect(
        service.login({ email: "admin@ama.local", password: "Admin@123" }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("user REJECTED -> ForbiddenException", async () => {
      await givenUser({ status: "REJECTED" });
      await expect(
        service.login({ email: "admin@ama.local", password: "Admin@123" }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("thanh cong -> tra token, response KHONG chua passwordHash", async () => {
      const result = await loginOnce();
      expect(result.accessToken).toBeTruthy();
      expect(result.refreshToken).toBeTruthy();
      expect(result.user).toEqual({
        id: "user-1",
        email: "admin@ama.local",
        role: "OWNER",
        organizationId: "org-1",
      });
      expect(result.user).not.toHaveProperty("passwordHash");
      expect(JSON.stringify(result)).not.toContain("$2b$");
    });

    it("DB chi luu SHA-256 hash, khong luu plaintext", async () => {
      const result = await loginOnce();
      const stored = prisma.refreshToken.rows[0];
      expect(stored.tokenHash).toBe(sha256(result.refreshToken));
      expect(stored.token).toBeNull();
      expect(stored.tokenHash).not.toBe(result.refreshToken);
      expect(JSON.stringify(stored)).not.toContain(result.refreshToken);
    });

    it("access token verify duoc bang JWT_SECRET", async () => {
      const result = await loginOnce();
      const decoded = jwt.verify(result.accessToken, { secret: JWT_SECRET }) as {
        sub: string;
        role: string;
      };
      expect(decoded.sub).toBe("user-1");
      expect(decoded.role).toBe("OWNER");
    });

    it("refresh token KHONG verify duoc bang JWT_SECRET (tach secret)", async () => {
      const result = await loginOnce();
      expect(() => jwt.verify(result.refreshToken, { secret: JWT_SECRET })).toThrow();
      expect(() =>
        jwt.verify(result.refreshToken, { secret: REFRESH_SECRET }),
      ).not.toThrow();
    });
  });

  // ===== REFRESH / ROTATION =====
  describe("refresh (rotation)", () => {
    it("token hop le -> cap cap moi va XOA ban ghi cu", async () => {
      const first = await loginOnce();
      const oldHash = sha256(first.refreshToken);
      expect(prisma.refreshToken.rows).toHaveLength(1);

      const second = await service.refresh(first.refreshToken);

      expect(second.refreshToken).not.toBe(first.refreshToken);
      expect(prisma.refreshToken.rows).toHaveLength(1);
      expect(prisma.refreshToken.rows[0].tokenHash).toBe(sha256(second.refreshToken));
      expect(prisma.refreshToken.rows.some((r) => r.tokenHash === oldHash)).toBe(false);
    });

    it("token cu sau rotation -> 401", async () => {
      const first = await loginOnce();
      await service.refresh(first.refreshToken);
      await expect(service.refresh(first.refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it("token khong ton tai trong DB -> 401 (khong 500)", async () => {
      const issued = await loginOnce();
      prisma.refreshToken.rows.length = 0;
      await expect(service.refresh(issued.refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it("token het han -> 401 + xoa khoi DB", async () => {
      const first = await loginOnce();
      prisma.refreshToken.rows[0].expiresAt = new Date(Date.now() - 1000);
      await expect(service.refresh(first.refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(prisma.refreshToken.rows).toHaveLength(0);
    });

    it("JWT het han (exp) -> 401", async () => {
      const expired = jwt.sign(
        { sub: "user-1", jti: "jti-expired", type: "refresh" },
        { secret: REFRESH_SECRET, expiresIn: -10 },
      );
      await expect(service.refresh(expired)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("JWT rac / chu ky sai / dung access token -> 401", async () => {
      const issued = await loginOnce();
      for (const bad of ["not-a-jwt", "a.b.c", issued.accessToken, ""]) {
        await expect(service.refresh(bad)).rejects.toBeInstanceOf(UnauthorizedException);
      }
    });

    it("token da revoke bi dung lai -> thu hoi TOAN BO phien cua user", async () => {
      const first = await loginOnce();
      await service.refresh(first.refreshToken);
      prisma.refreshToken.rows.push({
        id: "stolen",
        userId: "user-1",
        jti: "jti-old",
        tokenHash: sha256("stolen-token"),
        token: null,
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: null,
        userAgent: null,
        ipAddress: null,
        createdAt: new Date(),
      });
      prisma.refreshToken.findFirst = async () => ({
        ...prisma.refreshToken.rows[prisma.refreshToken.rows.length - 1],
        jti: "jti-old",
        tokenHash: sha256(first.refreshToken),
        revokedAt: new Date(),
        user: activeUser,
      });

      await expect(service.refresh(first.refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(prisma.refreshToken.rows).toHaveLength(0);
    });

    it("user bi khoa -> 401", async () => {
      const first = await loginOnce();
      wireRefreshLookup({ ...activeUser, status: "PENDING" });
      await expect(service.refresh(first.refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  // ===== LOGOUT =====
  describe("logout", () => {
    it("xoa token -> refresh lai token cu tra 401", async () => {
      const issued = await loginOnce();
      await expect(service.logout("user-1", issued.refreshToken)).resolves.toEqual({
        success: true,
      });
      expect(prisma.refreshToken.rows).toHaveLength(0);
      await expect(service.refresh(issued.refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it("idempotent: goi 2 lan khong throw", async () => {
      const issued = await loginOnce();
      await expect(service.logout("user-1", issued.refreshToken)).resolves.toEqual({
        success: true,
      });
      await expect(service.logout("user-1", issued.refreshToken)).resolves.toEqual({
        success: true,
      });
    });

    it("khong xoa phien cua user khac (userId la rang buoc)", async () => {
      const issued = await loginOnce();
      expect(prisma.refreshToken.rows).toHaveLength(1);

      await service.logout("someone-else", issued.refreshToken);

      expect(prisma.refreshToken.rows).toHaveLength(1);
      expect(prisma.refreshToken.rows[0].userId).toBe("user-1");
    });

    it("token rac -> van success", async () => {
      await expect(service.logout("user-1", "garbage")).resolves.toEqual({
        success: true,
      });
    });
  });

  // ===== LOGOUT ALL =====
  describe("logoutAll", () => {
    it("xoa moi phien cua user", async () => {
      await loginOnce();
      await loginOnce();
      expect(prisma.refreshToken.rows).toHaveLength(2);

      await expect(service.logoutAll("user-1")).resolves.toEqual({ success: true });
      expect(prisma.refreshToken.rows).toHaveLength(0);
    });
  });

  // ===== VALIDATE (JWT strategy) =====
  describe("validateUser", () => {
    it("ACTIVE -> tra user", async () => {
      prisma.user.findUnique.mockResolvedValue(activeUser);
      await expect(service.validateUser("user-1")).resolves.toMatchObject({ id: "user-1" });
    });

    it("khong ton tai -> null (strategy doi thanh 401)", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.validateUser("ghost")).resolves.toBeNull();
    });

    it("PENDING / REJECTED -> null", async () => {
      for (const status of ["PENDING", "REJECTED"] as const) {
        prisma.user.findUnique.mockResolvedValue({ ...activeUser, status });
        await expect(service.validateUser("user-1")).resolves.toBeNull();
      }
    });

    it("userId rong -> null, khong query DB", async () => {
      await expect(service.validateUser("")).resolves.toBeNull();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });
  });
});
