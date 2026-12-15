"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";

export type TeamRole = "ADMIN" | "EDITOR" | "VIEWER";

/** Membership + user (API trả về `include: { user: SAFE_USER_SELECT }`) */
export interface TeamMember {
  id: string;
  role: TeamRole | "OWNER";
  status: string;
  createdAt: string;
  user: {
    id: string;
    email: string;
    role: string;
    status: string;
    createdAt: string;
  };
}

/**
 * Hooks quản lý team.
 * Dùng apiClient (auth bằng httpOnly cookie + tự refresh) thay vì
 * đọc localStorage "accessToken" — token đó không tồn tại trong app.
 */
export const useTeam = () => {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiClient.get<TeamMember[]>("/team/members");
      setMembers(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không tải được thành viên",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const inviteMember = async (email: string, role: TeamRole) => {
    await apiClient.post("/team/invite", { email, role });
    await load();
  };

  const changeRole = async (membershipId: string, role: TeamRole) => {
    await apiClient.patch(`/team/members/${membershipId}/role`, { role });
    await load();
  };

  const removeMember = async (membershipId: string) => {
    await apiClient.delete(`/team/${membershipId}`);
    await load();
  };

  const suspendMember = async (membershipId: string) => {
    await apiClient.post(`/team/members/${membershipId}/suspend`, {});
    await load();
  };

  const activateMember = async (membershipId: string) => {
    await apiClient.post(`/team/members/${membershipId}/activate`, {});
    await load();
  };

  return {
    members,
    loading,
    error,
    reload: load,
    inviteMember,
    changeRole,
    removeMember,
    suspendMember,
    activateMember,
  };
};
