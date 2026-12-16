export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, message: string, body: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

const BASE = "/api"; // Next.js rewrite → http://localhost:3001

/**
 * Access token: giữ trong bộ nhớ (module scope) — không persist vì refresh
 * token đã nằm trong httpOnly cookie. Nhưng PHẢI đọc lại được để gắn
 * Authorization header cho các request sau khi login / sau khi refresh.
 */
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return accessToken;
  if (!accessToken) {
    // fallback cho phiên cũ dùng localStorage strategy
    try {
      accessToken = localStorage.getItem("accessToken");
    } catch {
      accessToken = null;
    }
  }
  return accessToken;
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("refreshToken");
}

export function setTokens(token: string, _refreshToken?: string) {
  accessToken = token;
  // Refresh token do backend set trong httpOnly cookie; không lưu ở client.
}

export function clearTokens() {
  accessToken = null;
  try {
    localStorage.removeItem("accessToken");
  } catch {
    // ignore
  }
}

/** Gọi refresh endpoint khi access token hết hạn */
/**
 * Single-flight refresh: nhiều request cùng 401 chỉ gọi /auth/refresh MỘT lần.
 * Nếu không, refresh token rotation sẽ thu hồi phiên (bị coi là dùng lại token cũ).
 */
let refreshPromise: Promise<string | null> | null = null;

/** Đang chuyển hướng về /login — tránh dội nhiều lần redirect. */
let redirecting = false;

async function refreshAccessToken(): Promise<string | null> {
  // HttpOnly cookie strategy: refresh token sent automatically via credentials: 'include'
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        // Refresh token nằm trong httpOnly cookie; body rỗng là hợp lệ.
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        accessToken: string;
        refreshToken?: string;
      };
      setTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|; )csrfToken=([^;]*)/);
  return m ? decodeURIComponent(m[1]) : null;
}

async function ensureCsrfToken(): Promise<string | null> {
  let csrf = getCsrfToken();
  if (!csrf) {
    // Xin API cấp csrfToken cookie qua endpoint health (GET, không cần auth)
    try {
      await fetch(`${BASE}/health/live`, { credentials: "include" });
    } catch {
      // bỏ qua, request chính sẽ báo lỗi rõ ràng
    }
    csrf = getCsrfToken();
  }
  return csrf;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const token = getAccessToken();
  const method = (options.method ?? "GET").toUpperCase();
  const csrf =
    method === "GET" || method === "HEAD" ? getCsrfToken() : await ensureCsrfToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(csrf ? { "X-CSRF-Token": csrf } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  // HttpOnly cookie strategy: cookie tự gửi tự động qua credentials: 'include'
  // LocalStorage strategy: uncomment dòng dưới và comment credentials
  const optionsWithCreds = {
    ...options,
    credentials: "include" as const, // HttpOnly cookie strategy
    // credentials: "omit" as const, // LocalStorage strategy
  };

  const res = await fetch(`${BASE}${path}`, { ...optionsWithCreds, headers });

  // Access token hết hạn → thử refresh 1 lần rồi gọi lại
  if (res.status === 401 && retry && !path.startsWith("/auth/")) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return request<T>(path, options, false);
    }
    clearTokens();
    // Chỉ redirect 1 lần: nếu không, nhiều request cùng 401 sẽ dội
    // hàng loạt profile load + /auth/me, vượt rate-limit và lặp mãi.
    if (typeof window !== "undefined" && !redirecting) {
      redirecting = true;
      const here = window.location.pathname;
      if (!here.startsWith("/login") && !here.startsWith("/register")) {
        window.location.href = "/login";
      } else {
        redirecting = false;
      }
    }
    throw new ApiError(401, "Phiên đã hết hạn", null);
  }

  if (!res.ok) {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    const msg =
      (body as { message?: string | string[] } | null)?.message ??
      res.statusText ??
      "Lỗi không xác định";
    throw new ApiError(
      res.status,
      Array.isArray(msg) ? msg.join(", ") : msg,
      body,
    );
  }

  if (res.status === 204) return undefined as unknown as T;
  return res.json();
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { method: "GET" });
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: "PATCH", body: JSON.stringify(body) });
}

export function apiDelete<T = void>(path: string): Promise<T> {
  return request<T>(path, { method: "DELETE" });
}

/** Upload multipart — không set Content-Type để browser tự set boundary */
export async function apiUpload<T>(
  path: string,
  formData: FormData,
): Promise<T> {
  const token = getAccessToken();
  const csrf = await ensureCsrfToken();
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    credentials: "include",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(csrf ? { "X-CSRF-Token": csrf } : {}),
    },
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(
      res.status,
      (body as { message?: string })?.message ?? res.statusText,
      body,
    );
  }
  return res.json();
}

// Export client object cho hooks
export const apiClient = {
  get: <T>(path: string) => apiGet<T>(path),
  post: <T>(path: string, body?: unknown) => apiPost<T>(path, body),
  patch: <T>(path: string, body: unknown) => apiPatch<T>(path, body),
  delete: <T = void>(path: string) => apiDelete<T>(path),
  upload: <T>(path: string, fd: FormData) => apiUpload<T>(path, fd),
};
