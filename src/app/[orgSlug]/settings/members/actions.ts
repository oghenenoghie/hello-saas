"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { sendInviteEmail } from "@/lib/email";

async function siteUrl() {
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (envUrl) return envUrl;
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${h.get("host")}`;
}

const inviteSchema = z.object({
  orgId: z.string().uuid(),
  orgSlug: z.string(),
  orgName: z.string(),
  email: z.string().trim().email(),
  role: z.enum(["admin", "member", "viewer"]),
});

export type MemberActionState = { error: string | null; success?: boolean };

export async function inviteMember(
  _prevState: MemberActionState,
  formData: FormData
): Promise<MemberActionState> {
  const parsed = inviteSchema.safeParse({
    orgId: formData.get("orgId"),
    orgSlug: formData.get("orgSlug"),
    orgName: formData.get("orgName"),
    email: formData.get("email"),
    role: formData.get("role"),
  });

  if (!parsed.success) {
    return { error: "Check the invite details and try again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("invite_member", {
      p_org_id: parsed.data.orgId,
      p_email: parsed.data.email,
      p_role: parsed.data.role,
    })
    .single();

  if (error || !data) {
    return {
      error: error?.message.includes("not authorized")
        ? "You don't have permission to invite members."
        : "Could not send the invite.",
    };
  }

  const invite = data as { id: string; token: string; expires_at: string };

  await sendInviteEmail({
    to: parsed.data.email,
    orgName: parsed.data.orgName,
    inviteUrl: `${await siteUrl()}/invite/${invite.token}`,
  });

  revalidatePath(`/${parsed.data.orgSlug}/settings/members`);
  return { error: null, success: true };
}

export async function updateMemberRole(
  orgId: string,
  orgSlug: string,
  userId: string,
  role: string
) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_member_role", {
    p_org_id: orgId,
    p_user_id: userId,
    p_role: role,
  });

  if (error) throw new Error(error.message);
  revalidatePath(`/${orgSlug}/settings/members`);
}

export async function removeMember(orgId: string, orgSlug: string, userId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_member", {
    p_org_id: orgId,
    p_user_id: userId,
  });

  if (error) throw new Error(error.message);
  revalidatePath(`/${orgSlug}/settings/members`);
}
