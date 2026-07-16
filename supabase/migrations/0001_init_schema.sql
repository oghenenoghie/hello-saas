-- 0001_init_schema.sql
-- Phase 1 foundation: organizations, memberships, invites, projects, audit_events.

create extension if not exists pgcrypto;

create type org_role as enum ('owner', 'admin', 'member', 'viewer');

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  stripe_customer_id text unique,
  created_at timestamptz not null default now()
);

create table memberships (
  org_id uuid not null references organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role org_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create index memberships_user_id_idx on memberships (user_id);

create table invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  email text not null,
  role org_role not null default 'member',
  token_hash text not null unique,
  invited_by uuid not null references auth.users (id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index invites_org_id_idx on invites (org_id);
create unique index invites_org_email_pending_idx
  on invites (org_id, email)
  where accepted_at is null;

create table projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  name text not null,
  description text,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create index projects_org_id_idx on projects (org_id);

create table audit_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  actor_id uuid references auth.users (id),
  action text not null,
  target_type text not null,
  target_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_events_org_id_created_at_idx
  on audit_events (org_id, created_at desc);
