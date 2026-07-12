import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getOrgContext } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";

const KNOWN_ACTIONS = [
  "organization.created",
  "invite.created",
  "invite.accepted",
  "member.role_changed",
  "member.removed",
];

export default async function AuditLogPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ action?: string; from?: string; to?: string }>;
}) {
  const { orgSlug } = await params;
  const { org } = await getOrgContext(orgSlug);
  const { action, from, to } = await searchParams;

  const supabase = await createClient();
  let query = supabase
    .from("audit_events")
    .select("id, action, target_type, metadata, created_at")
    .eq("org_id", org.id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (action) query = query.eq("action", action);
  if (from) query = query.gte("created_at", from);
  if (to) query = query.lte("created_at", to);

  const { data: events } = await query;

  return (
    <main className="flex flex-1 flex-col gap-6 p-8">
      <h1 className="font-heading text-2xl font-semibold text-text">
        Audit log
      </h1>

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-lg border border-line bg-surface p-4"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="action" className="text-sm font-medium text-text">
            Action
          </label>
          <select
            id="action"
            name="action"
            defaultValue={action ?? ""}
            className="h-9 rounded-md border border-line bg-graphite px-3 text-sm text-text outline-none focus-visible:border-iris"
          >
            <option value="">All actions</option>
            {KNOWN_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="from" className="text-sm font-medium text-text">
            From
          </label>
          <input
            id="from"
            name="from"
            type="date"
            defaultValue={from ?? ""}
            className="h-9 rounded-md border border-line bg-graphite px-3 text-sm text-text outline-none focus-visible:border-iris"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="to" className="text-sm font-medium text-text">
            To
          </label>
          <input
            id="to"
            name="to"
            type="date"
            defaultValue={to ?? ""}
            className="h-9 rounded-md border border-line bg-graphite px-3 text-sm text-text outline-none focus-visible:border-iris"
          />
        </div>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      <div className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
        {(events ?? []).map((e) => (
          <div
            key={e.id}
            className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-xs text-muted">
                {new Date(e.created_at).toLocaleString()}
              </span>
              <span className="text-text">{e.action}</span>
            </div>
            <Badge variant="secondary">{e.target_type}</Badge>
          </div>
        ))}
        {events?.length === 0 && (
          <p className="p-4 text-sm text-muted">No matching events.</p>
        )}
      </div>
    </main>
  );
}
