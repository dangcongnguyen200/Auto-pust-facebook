"use client";
import { useCallback, useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, setTokens, clearTokens } from "@/lib/api-client";

export interface AuthUser {
  userId: string;
  email: string;
  role: string;
  organizationId: string;
}

export const useAuth = () => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Access token nằm trong memory của api-client (không persist) nên
  // KHÔNG được dừng sớm theo getAccessToken() — luôn thử /auth/me,
  // api-client sẽ tự gọi /auth/refresh bằng httpOnly cookie.
  const loadUser = useCallback(async () => {
    try {
      const data = await apiClient.get<AuthUser>("/auth/me");
      setUser(data);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiClient.post<{
      user: AuthUser;
      accessToken: string;
      refreshToken: string;
    }>("/auth/login", { email, password });
    // Store refresh token in httpOnly cookie (set by backend)
    // Access token kept in memory only
    setTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(
    async (email: string, password: string, organizationName: string) => {
      // Register mới trả về PENDING — KHÔNG cấp token, phải chờ Admin duyệt
      const data = await apiClient.post<{
        message: string;
        status: string;
        user: { id: string; email: string; status: string };
      }>("/auth/register", { email, password, organizationName });
      return data;
    },
    [],
  );

  const logout = useCallback(async () => {
    // Clear memory token
    clearTokens();
    // Call backend để thu hồi refresh token + xoá cookie
    try {
      await apiClient.post("/auth/logout", {});
    } catch {
      // ignore — vẫn đăng xuất local
    }
    setUser(null);
    window.location.href = "/login";
  }, []);

  return { user, loading, login, register, logout, reload: loadUser };
};

// ============ ADMIN: USER APPROVAL ============
export interface PendingUser {
  id: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
  organization: { name: string };
}

export function usePendingUsers() {
  return useQuery({
    queryKey: ["auth", "pending-users"],
    queryFn: () => apiClient.get<PendingUser[]>("/auth/pending-users"),
    refetchInterval: 30_000,
  });
}

export function useApproveUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient.post(`/auth/users/${id}/approve`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["auth", "pending-users"] }),
  });
}

export function useRejectUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      apiClient.post(`/auth/users/${id}/reject`, { reason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["auth", "pending-users"] }),
  });
}
