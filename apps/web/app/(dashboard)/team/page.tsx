"use client";

import { useState } from "react";
import { useTeam, type TeamMember, type TeamRole } from "@/hooks/useTeam";
import { useAuth } from "@/hooks/useAuth";
import PageHeader from "@/components/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

const ROLES: TeamRole[] = ["ADMIN", "EDITOR", "VIEWER"];

const ROLE_STYLE: Record<string, string> = {
  OWNER: "bg-[var(--warning)]/15 text-[var(--warning)]",
  ADMIN: "bg-[var(--primary)]/15 text-[var(--primary-600)]",
  EDITOR: "bg-[var(--success)]/15 text-[var(--success)]",
  VIEWER: "bg-[var(--surface-3)] text-[var(--text-2)]",
};

export default function TeamPage() {
  const { user } = useAuth();
  const {
    members,
    loading,
    error,
    inviteMember,
    changeRole,
    removeMember,
    suspendMember,
    activateMember,
  } = useTeam();

  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamRole>("EDITOR");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canManage = user?.role === "ADMIN" || user?.role === "OWNER";

  const guard = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setNotice(null);
    try {
      await fn();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Thao tác thất bại");
    } finally {
      setBusyId(null);
    }
  };

  const handleInvite = async () => {
    if (!email.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      await inviteMember(email.trim(), role);
      setOpen(false);
      setEmail("");
      setRole("EDITOR");
      setNotice("Đã mời thành viên (mật khẩu tạm được tạo tự động).");
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : "Không mời được thành viên",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team & Roles"
        description="Quản lý thành viên tổ chức: mời, phân quyền, tạm khoá hoặc xoá."
        actions={
          canManage
            ? [
                {
                  label: "+ Mời thành viên",
                  variant: "primary",
                  onClick: () => setOpen(true),
                },
              ]
            : []
        }
      />

      {notice && (
        <div className="surface-card p-3 text-sm border-l-4 border-[var(--primary-500)]">
          {notice}
        </div>
      )}

      {loading ? (
        <Skeleton className="h-64 w-full rounded-lg" />
      ) : error ? (
        <div className="surface-card p-6 text-sm text-[var(--error)]">
          {error}
        </div>
      ) : members.length === 0 ? (
        <div className="surface-card p-8 text-center">
          <p className="text-[var(--text-1)] font-medium mb-1">
            Chưa có thành viên
          </p>
          <p className="text-sm text-[var(--text-2)] mb-4">
            Mời đồng nghiệp vào workspace để cộng tác.
          </p>
          {canManage && (
            <Button onClick={() => setOpen(true)}>+ Mời thành viên</Button>
          )}
        </div>
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-[var(--text-3)] border-b border-[var(--border)]">
              <tr>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Vai trò</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Tham gia</th>
                <th className="px-4 py-3 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m: TeamMember) => {
                const suspended =
                  m.user.status === "SUSPENDED" || m.status === "SUSPENDED";
                const isOwner = m.role === "OWNER";
                return (
                  <tr
                    key={m.id}
                    className="border-b border-[var(--border)] last:border-0"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-[var(--text-1)]">
                        {m.user.email}
                      </p>
                      <p className="text-xs text-[var(--text-3)]">
                        {m.user.id.slice(0, 8)}…
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {isOwner || !canManage ? (
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            ROLE_STYLE[m.role] ?? ROLE_STYLE.VIEWER
                          }`}
                        >
                          {m.role}
                        </span>
                      ) : (
                        <select
                          value={m.role}
                          disabled={busyId === m.id}
                          onChange={(e) =>
                            guard(m.id, () =>
                              changeRole(m.id, e.target.value as TeamRole),
                            )
                          }
                          className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs"
                          aria-label={`Đổi vai trò ${m.user.email}`}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          suspended
                            ? "bg-[var(--error)]/15 text-[var(--error)]"
                            : "bg-[var(--success)]/15 text-[var(--success)]"
                        }`}
                      >
                        {suspended ? "TẠM KHOÁ" : "HOẠT ĐỘNG"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-3)]">
                      {new Date(m.createdAt).toLocaleDateString("vi-VN")}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {canManage && !isOwner && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyId === m.id}
                              onClick={() =>
                                guard(m.id, () =>
                                  suspended
                                    ? activateMember(m.id)
                                    : suspendMember(m.id),
                                )
                              }
                            >
                              {suspended ? "Mở khoá" : "Tạm khoá"}
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={busyId === m.id}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Xoá ${m.user.email} khỏi tổ chức?`,
                                  )
                                ) {
                                  guard(m.id, () => removeMember(m.id));
                                }
                              }}
                            >
                              Xoá
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onOpenChange={setOpen} title="Mời thành viên">
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Email *</span>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="mt-1"
            />
          </label>
          <label className="block text-sm">
            <span className="text-[var(--text-2)]">Vai trò</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as TeamRole)}
              className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button onClick={handleInvite} disabled={saving || !email.trim()}>
              {saving ? "Đang mời…" : "Mời"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
