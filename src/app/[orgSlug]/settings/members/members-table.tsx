"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { MembershipRole } from "@/lib/org";
import { removeMember, updateMemberRole } from "./actions";

type Member = {
  user_id: string;
  email: string;
  role: MembershipRole;
  created_at: string;
};

export function MembersTable({
  orgId,
  orgSlug,
  members,
  currentUserId,
  currentRole,
}: {
  orgId: string;
  orgSlug: string;
  members: Member[];
  currentUserId: string;
  currentRole: MembershipRole;
}) {
  const canManage = currentRole === "owner" || currentRole === "admin";
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleRoleChange(userId: string, role: string) {
    setError(null);
    startTransition(async () => {
      try {
        await updateMemberRole(orgId, orgSlug, userId, role);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not update role.");
      }
    });
  }

  function handleRemove(userId: string) {
    setError(null);
    startTransition(async () => {
      try {
        await removeMember(orgId, orgSlug, userId);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not remove member.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
        {members.map((m) => {
          const isSelf = m.user_id === currentUserId;
          const canEditRow = canManage && !isSelf;

          return (
            <div
              key={m.user_id}
              className="flex items-center justify-between gap-4 px-4 py-3"
            >
              <div className="flex flex-col gap-0.5">
                <span className="text-sm text-text">{m.email}</span>
                <span className="font-mono text-xs text-muted">
                  joined {new Date(m.created_at).toLocaleDateString()}
                </span>
              </div>

              <div className="flex items-center gap-3">
                {canEditRow ? (
                  <select
                    value={m.role}
                    disabled={pending}
                    onChange={(e) => handleRoleChange(m.user_id, e.target.value)}
                    className="h-8 rounded-md border border-line bg-graphite px-2 text-sm text-text outline-none focus-visible:border-iris disabled:opacity-50"
                  >
                    {currentRole === "owner" && <option value="owner">Owner</option>}
                    <option value="admin">Admin</option>
                    <option value="member">Member</option>
                    <option value="viewer">Viewer</option>
                  </select>
                ) : (
                  <Badge variant="secondary">{m.role}</Badge>
                )}

                {canEditRow && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={pending || (m.role === "owner" && currentRole !== "owner")}
                    onClick={() => handleRemove(m.user_id)}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
