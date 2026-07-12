"use client";

import { useRouter } from "next/navigation";
import type { UserOrg } from "@/lib/org";

export function OrgSwitcher({
  current,
  orgs,
}: {
  current: { slug: string; name: string };
  orgs: UserOrg[];
}) {
  const router = useRouter();

  return (
    <select
      value={current.slug}
      onChange={(e) => router.push(`/${e.target.value}`)}
      className="w-full rounded-md border border-line bg-graphite px-2 py-1.5 text-sm text-text outline-none focus-visible:border-iris"
    >
      {orgs.map(
        (o) =>
          o.organizations && (
            <option key={o.organizations.slug} value={o.organizations.slug}>
              {o.organizations.name}
            </option>
          )
      )}
    </select>
  );
}
