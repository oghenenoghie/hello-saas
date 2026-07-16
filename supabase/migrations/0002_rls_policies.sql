-- 0002_rls_policies.sql
-- RLS on every tenant table, enforced through a single security-definer
-- role-check helper so the logic lives in one place, not copy-pasted
-- across policies.

create function has_org_role(target_org uuid, allowed text[])
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from memberships
    where org_id = target_org
      and user_id = auth.uid()
      and role::text = any(allowed)
  );
$$;

create function is_org_member(target_org uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select has_org_role(target_org, array['owner', 'admin', 'member', 'viewer']);
$$;

alter table organizations enable row level security;
alter table memberships enable row level security;
alter table invites enable row level security;
alter table projects enable row level security;
alter table audit_events enable row level security;

-- organizations ---------------------------------------------------------

create policy "members read own org"
on organizations for select
to authenticated
using (is_org_member(id));

-- Any authenticated user may create an org row; the owner membership is
-- inserted in the same transaction by the onboarding server action.
create policy "authenticated users create orgs"
on organizations for insert
to authenticated
with check (true);

create policy "owner or admin update org"
on organizations for update
to authenticated
using (has_org_role(id, array['owner', 'admin']))
with check (has_org_role(id, array['owner', 'admin']));

create policy "owner deletes org"
on organizations for delete
to authenticated
using (has_org_role(id, array['owner']));

-- memberships -------------------------------------------------------------

create policy "members read own org memberships"
on memberships for select
to authenticated
using (is_org_member(org_id));

-- Bootstraps the first (owner) membership when an org is created, and
-- lets owners/admins add members directly. Invite acceptance is handled
-- by a security-definer RPC (added in Phase 2) since the invitee has no
-- membership yet to satisfy has_org_role.
create policy "self insert as owner or owner/admin insert member"
on memberships for insert
to authenticated
with check (
  (user_id = auth.uid() and role = 'owner')
  or has_org_role(org_id, array['owner', 'admin'])
);

create policy "owner or admin update membership role"
on memberships for update
to authenticated
using (has_org_role(org_id, array['owner', 'admin']))
with check (has_org_role(org_id, array['owner', 'admin']));

create policy "owner or admin remove membership"
on memberships for delete
to authenticated
using (has_org_role(org_id, array['owner', 'admin']));

-- invites -------------------------------------------------------------------

create policy "owner or admin read invites"
on invites for select
to authenticated
using (has_org_role(org_id, array['owner', 'admin']));

create policy "owner or admin create invites"
on invites for insert
to authenticated
with check (has_org_role(org_id, array['owner', 'admin']));

create policy "owner or admin update invites"
on invites for update
to authenticated
using (has_org_role(org_id, array['owner', 'admin']))
with check (has_org_role(org_id, array['owner', 'admin']));

create policy "owner or admin revoke invites"
on invites for delete
to authenticated
using (has_org_role(org_id, array['owner', 'admin']));

-- projects --------------------------------------------------------------

create policy "members read org projects"
on projects for select
to authenticated
using (is_org_member(org_id));

create policy "owner admin member create projects"
on projects for insert
to authenticated
with check (has_org_role(org_id, array['owner', 'admin', 'member']));

create policy "owner admin member update projects"
on projects for update
to authenticated
using (has_org_role(org_id, array['owner', 'admin', 'member']))
with check (has_org_role(org_id, array['owner', 'admin', 'member']));

create policy "owner admin member delete projects"
on projects for delete
to authenticated
using (has_org_role(org_id, array['owner', 'admin', 'member']));

-- audit_events ------------------------------------------------------------
-- Append-only: no update/delete policies exist for any role.

create policy "members read org audit events"
on audit_events for select
to authenticated
using (is_org_member(org_id));

create policy "members write own audit events"
on audit_events for insert
to authenticated
with check (is_org_member(org_id) and actor_id = auth.uid());
