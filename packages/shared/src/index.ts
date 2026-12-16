// Shared types for AMA Publishing Enterprise

export interface HealthCheckResponse {
  status: string;
  timestamp: string;
  db: 'connected' | 'disconnected';
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}export * from "./stealth";
export * from "./crypto";
export * from "./creative-topics";
/** Chuẩn hóa URL phục vụ file tĩnh qua API server. Quy ước duy nhất: /api/static/<relPath> */
export function toStaticUrl(relPath?: string | null): string | undefined {
  if (!relPath) return undefined;
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  return `/api/static/${normalized}`;
}
