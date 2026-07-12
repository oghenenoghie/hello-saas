-- Helio lives in its own Postgres schema so it stays fully isolated from the
-- other applications sharing this Supabase project.
create schema if not exists helio;

-- Expose the schema over PostgREST alongside the default "public" schema.
alter role authenticator set pgrst.db_schemas = 'public, helio';
notify pgrst, 'reload config';

create type helio.membership_role as enum ('owner', 'admin', 'member', 'viewer');

create table helio.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  stripe_customer_id text unique,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table helio.memberships (
  org_id uuid not null references helio.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role helio.membership_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create index memberships_user_id_idx on helio.memberships(user_id);

create table helio.invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references helio.organizations(id) on delete cascade,
  email text not null,
  role helio.membership_role not null default 'member',
  token_hash text not null unique,
  invited_by uuid not null references auth.users(id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index invites_org_id_idx on helio.invites(org_id);
create index invites_email_idx on helio.invites(email);

create table helio.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  stripe_price_id text not null unique,
  seat_price_cents integer not null,
  features jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table helio.subscriptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null unique references helio.organizations(id) on delete cascade,
  plan_id uuid references helio.plans(id),
  stripe_subscription_id text unique,
  status text not null default 'trialing',
  seats integer not null default 1,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table helio.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references helio.organizations(id) on delete cascade,
  name text not null,
  description text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_org_id_idx on helio.projects(org_id);

create table helio.audit_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references helio.organizations(id) on delete cascade,
  actor_id uuid references auth.users(id),
  action text not null,
  target_type text not null,
  target_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_events_org_id_idx on helio.audit_events(org_id);

create function helio.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_updated_at
  before update on helio.subscriptions
  for each row execute function helio.set_updated_at();

create trigger set_updated_at
  before update on helio.projects
  for each row execute function helio.set_updated_at();
