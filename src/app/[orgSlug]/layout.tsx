import Link from "next/link";
import { getOrgContext, getUserOrgs } from "@/lib/org";
import { OrgSwitcher } from "@/components/org-switcher";
import { signOut } from "@/app/auth/actions";

export default async function OrgLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const { org } = await getOrgContext(orgSlug);
  const orgs = await getUserOrgs();

  return (
    <div className="flex flex-1">
      <aside className="flex w-60 shrink-0 flex-col justify-between border-r border-line bg-surface p-4">
        <div className="flex flex-col gap-6">
          <OrgSwitcher current={org} orgs={orgs} />
          <nav className="flex flex-col gap-1 text-sm">
            <Link
              href={`/${org.slug}`}
              className="rounded-md px-2 py-1.5 text-text hover:bg-graphite"
            >
              Dashboard
            </Link>
            <div className="mt-3 px-2 text-xs uppercase tracking-wide text-muted">
              Settings
            </div>
            <Link
              href={`/${org.slug}/settings/members`}
              className="rounded-md px-2 py-1.5 text-text hover:bg-graphite"
            >
              Members
            </Link>
            <Link
              href={`/${org.slug}/settings/audit`}
              className="rounded-md px-2 py-1.5 text-text hover:bg-graphite"
            >
              Audit log
            </Link>
          </nav>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            className="w-full rounded-md px-2 py-1.5 text-left text-sm text-muted hover:bg-graphite hover:text-text"
          >
            Sign out
          </button>
        </form>
      </aside>
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}
