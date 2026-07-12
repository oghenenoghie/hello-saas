import { getOrgContext } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";
import { InviteForm } from "./invite-form";
import { MembersTable } from "./members-table";

export default async function MembersPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const { org, role, user } = await getOrgContext(orgSlug);
  const canManage = role === "owner" || role === "admin";

  const supabase = await createClient();
  const { data: members } = await supabase.rpc("get_org_members", {
    target_org: org.id,
  });

  return (
    <main className="flex flex-1 flex-col gap-6 p-8">
      <h1 className="font-heading text-2xl font-semibold text-text">Members</h1>

      {canManage && (
        <InviteForm
          orgId={org.id}
          orgSlug={org.slug}
          orgName={org.name}
          canGrantAdmin={role === "owner" || role === "admin"}
        />
      )}

      <MembersTable
        orgId={org.id}
        orgSlug={org.slug}
        members={members ?? []}
        currentUserId={user.id}
        currentRole={role}
      />
    </main>
  );
}
