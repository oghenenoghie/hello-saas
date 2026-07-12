import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type MembershipRole = "owner" | "admin" | "member" | "viewer";

export type OrgContext = {
  user: { id: string; email: string };
  org: { id: string; slug: string; name: string };
  role: MembershipRole;
};

export type UserOrg = {
  role: MembershipRole;
  organizations: { id: string; slug: string; name: string } | null;
};

// RLS already scopes the organizations SELECT to orgs the caller is a
// member of, so a missing row here means "not a member" — no separate
// authorization check needed beyond the membership lookup for the role.
export const getOrgContext = cache(async (orgSlug: string): Promise<OrgContext> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("id, slug, name")
    .eq("slug", orgSlug)
    .maybeSingle();

  if (!org) {
    notFound();
  }

  const { data: membership } = await supabase
    .from("memberships")
    .select("role")
    .eq("org_id", org.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership) {
    notFound();
  }

  return {
    user: { id: user.id, email: user.email! },
    org,
    role: membership.role as MembershipRole,
  };
});

export const getUserOrgs = cache(async (): Promise<UserOrg[]> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data } = await supabase
    .from("memberships")
    .select("role, organizations(id, slug, name)")
    .eq("user_id", user.id);

  return (data ?? []) as unknown as UserOrg[];
});
