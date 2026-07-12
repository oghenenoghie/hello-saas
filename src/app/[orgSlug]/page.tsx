import { Badge } from "@/components/ui/badge";
import { getOrgContext } from "@/lib/org";

export default async function OrgDashboardPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const { org, role } = await getOrgContext(orgSlug);

  return (
    <main className="flex flex-1 flex-col gap-3 p-8">
      <div className="flex items-center gap-3">
        <h1 className="font-heading text-2xl font-semibold text-text">
          {org.name}
        </h1>
        <Badge variant="secondary">{role}</Badge>
      </div>
      <p className="text-sm text-muted">
        Manage members and review the audit log from the sidebar.
      </p>
    </main>
  );
}
