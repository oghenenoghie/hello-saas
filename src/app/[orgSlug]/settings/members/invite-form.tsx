"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inviteMember, type MemberActionState } from "./actions";

const initialState: MemberActionState = { error: null };

export function InviteForm({
  orgId,
  orgSlug,
  orgName,
  canGrantAdmin,
}: {
  orgId: string;
  orgSlug: string;
  orgName: string;
  canGrantAdmin: boolean;
}) {
  const [state, formAction, pending] = useActionState(inviteMember, initialState);

  return (
    <form
      action={formAction}
      className="flex flex-wrap items-end gap-3 rounded-lg border border-line bg-surface p-4"
    >
      <input type="hidden" name="orgId" value={orgId} />
      <input type="hidden" name="orgSlug" value={orgSlug} />
      <input type="hidden" name="orgName" value={orgName} />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="invite-email">Email</Label>
        <Input
          id="invite-email"
          name="email"
          type="email"
          placeholder="teammate@company.com"
          required
          className="w-64"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="invite-role">Role</Label>
        <select
          id="invite-role"
          name="role"
          defaultValue="member"
          className="h-9 rounded-md border border-line bg-graphite px-3 text-sm text-text outline-none focus-visible:border-iris"
        >
          {canGrantAdmin && <option value="admin">Admin</option>}
          <option value="member">Member</option>
          <option value="viewer">Viewer</option>
        </select>
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? "Sending..." : "Send invite"}
      </Button>

      {state.error && <p className="w-full text-sm text-danger">{state.error}</p>}
      {state.success && (
        <p className="w-full text-sm text-positive">Invite sent.</p>
      )}
    </form>
  );
}
