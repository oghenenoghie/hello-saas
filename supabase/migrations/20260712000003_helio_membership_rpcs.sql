-- Audit "organization.created" from inside the RPC that creates it.
create or replace function helio.create_organization(p_name text, p_slug text)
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

  insert into helio.audit_events (org_id, actor_id, action, target_type, target_id, metadata)
  values (v_org.id, auth.uid(), 'organization.created', 'organization', v_org.id,
    jsonb_build_object('name', p_name));

  return v_org;
end;
$$;

-- Returns the member roster with emails joined in from auth.users, which
-- regular clients can't query directly. Callers must already be a member of
-- the org they're asking about.
create function helio.get_org_members(target_org uuid)
returns table (
  user_id uuid,
  email text,
  role helio.membership_role,
  created_at timestamptz
)
language sql
security definer
stable
set search_path = helio, pg_temp
as $$
  select m.user_id, u.email, m.role, m.created_at
  from helio.memberships m
  join auth.users u on u.id = m.user_id
  where m.org_id = target_org
    and exists (
      select 1 from helio.memberships mm
      where mm.org_id = target_org and mm.user_id = auth.uid()
    )
  order by m.created_at asc;
$$;

grant execute on function helio.get_org_members(uuid) to authenticated;

-- Invites can't be created directly (see invites RLS) because token
-- generation/hashing has to happen server-side. Can't invite someone
-- directly as 'owner' — ownership only moves via update_member_role,
-- and only an existing owner can grant it.
create function helio.invite_member(p_org_id uuid, p_email text, p_role helio.membership_role)
returns table (id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = helio, pg_temp
as $$
declare
  v_token text;
  v_token_hash text;
  v_invite_id uuid;
  v_expires timestamptz := now() + interval '7 days';
begin
  if p_role = 'owner' then
    raise exception 'cannot invite as owner; transfer ownership after they join instead';
  end if;

  if not helio.has_org_role(p_org_id, array['owner', 'admin']::helio.membership_role[]) then
    raise exception 'not authorized';
  end if;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  v_token_hash := encode(extensions.digest(v_token, 'sha256'), 'hex');

  insert into helio.invites (org_id, email, role, token_hash, invited_by, expires_at)
  values (p_org_id, lower(p_email), p_role, v_token_hash, auth.uid(), v_expires)
  returning invites.id into v_invite_id;

  insert into helio.audit_events (org_id, actor_id, action, target_type, target_id, metadata)
  values (p_org_id, auth.uid(), 'invite.created', 'invite', v_invite_id,
    jsonb_build_object('email', lower(p_email), 'role', p_role));

  return query select v_invite_id, v_token, v_expires;
end;
$$;

grant execute on function helio.invite_member(uuid, text, helio.membership_role) to authenticated;

-- The invited email must match the caller's own verified email — accepting
-- someone else's invite isn't possible even with the raw token, since the
-- token only proves knowledge of the link, not identity.
create function helio.accept_invite(p_token text)
returns helio.memberships
language plpgsql
security definer
set search_path = helio, pg_temp
as $$
declare
  v_invite helio.invites;
  v_membership helio.memberships;
  v_email text := auth.jwt() ->> 'email';
begin
  if auth.uid() is null then
    raise exception 'must be authenticated';
  end if;

  select * into v_invite
  from helio.invites
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and accepted_at is null
    and expires_at > now();

  if v_invite.id is null then
    raise exception 'invite not found or expired';
  end if;

  if lower(v_invite.email) <> lower(coalesce(v_email, '')) then
    raise exception 'invite email mismatch';
  end if;

  insert into helio.memberships (org_id, user_id, role)
  values (v_invite.org_id, auth.uid(), v_invite.role)
  on conflict (org_id, user_id) do update set role = excluded.role
  returning * into v_membership;

  update helio.invites set accepted_at = now() where id = v_invite.id;

  insert into helio.audit_events (org_id, actor_id, action, target_type, target_id, metadata)
  values (v_invite.org_id, auth.uid(), 'invite.accepted', 'membership', v_invite.id,
    jsonb_build_object('role', v_invite.role));

  return v_membership;
end;
$$;

grant execute on function helio.accept_invite(text) to authenticated;

-- Granting 'owner' is an ownership transfer and requires the caller to
-- already be an owner; any other role change just needs owner/admin.
create function helio.update_member_role(p_org_id uuid, p_user_id uuid, p_role helio.membership_role)
returns helio.memberships
language plpgsql
security definer
set search_path = helio, pg_temp
as $$
declare
  v_membership helio.memberships;
begin
  if p_role = 'owner' then
    if not helio.has_org_role(p_org_id, array['owner']::helio.membership_role[]) then
      raise exception 'not authorized';
    end if;
  else
    if not helio.has_org_role(p_org_id, array['owner', 'admin']::helio.membership_role[]) then
      raise exception 'not authorized';
    end if;
  end if;

  update helio.memberships
  set role = p_role
  where org_id = p_org_id and user_id = p_user_id
  returning * into v_membership;

  if v_membership.user_id is null then
    raise exception 'membership not found';
  end if;

  insert into helio.audit_events (org_id, actor_id, action, target_type, target_id, metadata)
  values (p_org_id, auth.uid(), 'member.role_changed', 'membership', p_user_id,
    jsonb_build_object('role', p_role));

  return v_membership;
end;
$$;

grant execute on function helio.update_member_role(uuid, uuid, helio.membership_role) to authenticated;

-- Removing an owner requires the caller to be an owner themselves, even
-- though owner/admin can otherwise remove anyone — otherwise an admin could
-- remove the owner and inherit an ownerless org.
create function helio.remove_member(p_org_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = helio, pg_temp
as $$
declare
  v_target_role helio.membership_role;
begin
  if not helio.has_org_role(p_org_id, array['owner', 'admin']::helio.membership_role[]) then
    raise exception 'not authorized';
  end if;

  select role into v_target_role
  from helio.memberships
  where org_id = p_org_id and user_id = p_user_id;

  if v_target_role is null then
    raise exception 'membership not found';
  end if;

  if v_target_role = 'owner'
     and not helio.has_org_role(p_org_id, array['owner']::helio.membership_role[]) then
    raise exception 'not authorized';
  end if;

  delete from helio.memberships where org_id = p_org_id and user_id = p_user_id;

  insert into helio.audit_events (org_id, actor_id, action, target_type, target_id, metadata)
  values (p_org_id, auth.uid(), 'member.removed', 'membership', p_user_id,
    jsonb_build_object('role', v_target_role));
end;
$$;

grant execute on function helio.remove_member(uuid, uuid) to authenticated;
