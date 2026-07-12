-- Role-check helper. security definer + a pinned search_path so it can read
-- helio.memberships regardless of the caller's own RLS grants, without being
-- vulnerable to search_path hijacking.
create function helio.has_org_role(target_org uuid, allowed helio.membership_role[])
returns boolean
language sql
security definer
stable
set search_path = helio, pg_temp
as $$
  select exists (
    select 1 from helio.memberships
    where org_id = target_org
      and user_id = auth.uid()
      and role = any(allowed)
  );
$$;

-- Atomic org creation: insert the org and its owner membership together so
-- there is never a moment where an org exists with zero members. Regular
-- INSERT policies on organizations/memberships are intentionally omitted;
-- this RPC is the only path.
create function helio.create_organization(p_name text, p_slug text)
returns helio.organizations
language plpgsql
security definer
set search_path = helio, pg_temp
as $$
declare
  v_org helio.organizations;
begin
  if auth.uid() is null then
    raise exception 'must be authenticated';
  end if;

  insert into helio.organizations (name, slug, created_by)
  values (p_name, p_slug, auth.uid())
  returning * into v_org;

  insert into helio.memberships (org_id, user_id, role)
  values (v_org.id, auth.uid(), 'owner');

  return v_org;
end;
$$;

grant execute on function helio.create_organization(text, text) to authenticated;

alter table helio.organizations enable row level security;
alter table helio.memberships enable row level security;
alter table helio.invites enable row level security;
alter table helio.plans enable row level security;
alter table helio.subscriptions enable row level security;
alter table helio.projects enable row level security;
alter table helio.audit_events enable row level security;

-- organizations: members can read; owner/admin can update general settings;
-- only the owner can delete.
create policy "members read own org"
  on helio.organizations for select
  using (id in (select org_id from helio.memberships where user_id = auth.uid()));

create policy "owner or admin update org"
  on helio.organizations for update
  using (helio.has_org_role(id, array['owner', 'admin']::helio.membership_role[]));

create policy "owner delete org"
  on helio.organizations for delete
  using (helio.has_org_role(id, array['owner']::helio.membership_role[]));

-- memberships: members can see their org roster; owner/admin can change
-- roles or remove members. No direct insert policy — membership creation
-- goes through create_organization() or the (future) invite-accept RPC.
create policy "members read own org roster"
  on helio.memberships for select
  using (org_id in (select org_id from helio.memberships where user_id = auth.uid()));

create policy "owner or admin update roles"
  on helio.memberships for update
  using (helio.has_org_role(org_id, array['owner', 'admin']::helio.membership_role[]));

create policy "owner or admin remove members"
  on helio.memberships for delete
  using (helio.has_org_role(org_id, array['owner', 'admin']::helio.membership_role[]));

-- invites: owner/admin manage them; an invited user can see invites
-- addressed to their own email so they can accept.
create policy "owner or admin read invites"
  on helio.invites for select
  using (
    helio.has_org_role(org_id, array['owner', 'admin']::helio.membership_role[])
    or email = (auth.jwt() ->> 'email')
  );

create policy "owner or admin create invites"
  on helio.invites for insert
  with check (helio.has_org_role(org_id, array['owner', 'admin']::helio.membership_role[]));

create policy "owner or admin delete invites"
  on helio.invites for delete
  using (helio.has_org_role(org_id, array['owner', 'admin']::helio.membership_role[]));

-- plans: public read (pricing page); writes are admin-only via service role.
create policy "anyone reads plans"
  on helio.plans for select
  using (true);

-- subscriptions: any org member can see billing status; all writes happen
-- through the Stripe webhook handler using the service role key, which
-- bypasses RLS entirely — there are intentionally no insert/update policies
-- for authenticated users.
create policy "members read own org subscription"
  on helio.subscriptions for select
  using (org_id in (select org_id from helio.memberships where user_id = auth.uid()));

-- projects: viewers can read; owner/admin/member can create and edit.
create policy "members read own org projects"
  on helio.projects for select
  using (org_id in (select org_id from helio.memberships where user_id = auth.uid()));

create policy "editors create projects"
  on helio.projects for insert
  with check (
    helio.has_org_role(org_id, array['owner', 'admin', 'member']::helio.membership_role[])
  );

create policy "editors update projects"
  on helio.projects for update
  using (
    helio.has_org_role(org_id, array['owner', 'admin', 'member']::helio.membership_role[])
  );

create policy "editors delete projects"
  on helio.projects for delete
  using (
    helio.has_org_role(org_id, array['owner', 'admin', 'member']::helio.membership_role[])
  );

-- audit_events: owner/admin can read the log; any member can write an entry
-- for their own action within their own org. Append-only — no update/delete
-- policies means those operations are denied by default under RLS.
create policy "owner or admin read audit log"
  on helio.audit_events for select
  using (helio.has_org_role(org_id, array['owner', 'admin']::helio.membership_role[]));

create policy "members write own audit events"
  on helio.audit_events for insert
  with check (
    actor_id = auth.uid()
    and org_id in (select org_id from helio.memberships where user_id = auth.uid())
  );
