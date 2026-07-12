# Helio — Multi-Tenant B2B SaaS Platform

Helio is a production-grade reference implementation of a multi-tenant B2B SaaS product. It exists to demonstrate the three things every SaaS company's take-home or system-design interview screens for: modeling multi-tenancy without leaking data across tenants, taking money reliably, and enforcing roles and permissions correctly.

> A production-grade multi-tenant SaaS foundation: organizations, seat-based Stripe billing, role-based access control, and Postgres row-level security that provably isolates tenants.

## Status

Phase 1 (Foundation) is complete: the Next.js app is scaffolded with the Helio design tokens wired up, Supabase auth (magic link + Google OAuth) is connected, and the full schema + RLS policies are live. See [Build State](#build-state) below for the current checklist. A Claude Code skill describing the full project context lives at [`.claude/skills/helio-saas-platform/SKILL.md`](.claude/skills/helio-saas-platform/SKILL.md) and should be consulted before generating any code for this project, to keep schema, conventions, and design tokens consistent across sessions.

### Database note

The only Supabase project available at bootstrap time was already shared by several unrelated apps (a Django e-commerce backend, an LMS, a "drydock" project) and was at its free-tier project limit, so a second dedicated project couldn't be created. Instead, Helio's entire schema lives in its own `helio` Postgres schema inside that shared project (`vbjtwxekinrtwnkuteou`) — exposed to PostgREST separately from `public`, with RLS enabled on every table. It doesn't touch the other apps' `public`-schema tables. If a dedicated project becomes available later, the migrations in `supabase/migrations/` can be replayed there unchanged (they're schema-qualified, not tied to being co-located).

### shadcn/ui note

This session's egress policy blocks `ui.shadcn.com`, so the `shadcn` CLI can't fetch component source. The core primitives (`Button`, `Input`, `Label`, `Card`, `Badge`) were hand-authored in `src/components/ui/` following the same pattern (Radix primitives + `class-variance-authority` + Tailwind) with a valid `components.json`, so `npx shadcn add <component>` will work normally once run somewhere with network access to that host.

## Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js 15 (App Router), TypeScript (strict), Tailwind CSS, shadcn/ui, Framer Motion (restrained) |
| Backend | Next.js Route Handlers + Server Actions |
| Database | Supabase Postgres, with Row-Level Security enabled on every tenant table |
| Auth | Supabase Auth (email magic link + Google OAuth) |
| Payments | Stripe Billing — subscriptions, seat-based quantity, customer portal, webhooks |
| Email | Resend (invites, receipts, seat-limit warnings) |
| Deployment | Vercel + Supabase Cloud, with GitHub Actions for typecheck/lint/test |

## Core concepts

### Multi-tenancy

Every tenant-scoped table carries an `org_id`, and access is enforced at the database layer via Postgres Row-Level Security — not just in application code. A dedicated test suite (`tests/rls.spec.ts`, once implemented) authenticates as a user in one organization and asserts that every query against another organization's rows returns zero rows or a permission error. This is the centerpiece proof of tenant isolation in the repo.

### Data model

```
Organization ──< Membership >── User
     │
     ├──< Invite
     ├──< Subscription ──< Plan
     ├──< Project
     └──< AuditEvent
```

- **organizations** — tenant root (`id`, `name`, `slug`, `stripe_customer_id`)
- **memberships** — join table between users and organizations, carrying `role` (`owner`, `admin`, `member`, `viewer`); composite primary key on `(org_id, user_id)`
- **invites** — pending invitations, keyed by hashed token with an expiry
- **subscriptions** / **plans** — Stripe-backed billing state per organization
- **projects** — the in-app work entity that tenancy isolation is demonstrated against
- **audit_events** — an append-only log of every mutation, written in the same transaction as the mutation itself

### Roles & permissions

Authorization is enforced in three independent layers — Postgres RLS, a server-side `assertRole()` guard, and UI-level hide/disable — with the database treated as the layer of record.

| Action | Owner | Admin | Member | Viewer |
|---|:-:|:-:|:-:|:-:|
| View projects | ✓ | ✓ | ✓ | ✓ |
| Create/edit projects | ✓ | ✓ | ✓ | — |
| Invite members | ✓ | ✓ | — | — |
| Change roles | ✓ | ✓ | — | — |
| Remove members | ✓ | ✓ | — | — |
| Manage billing | ✓ | — | — | — |
| Delete organization | ✓ | — | — | — |
| Transfer ownership | ✓ | — | — | — |

### Billing

Stripe webhooks (not the checkout redirect) are the source of truth for subscription state. The webhook handler verifies signatures, is idempotent against Stripe's at-least-once delivery, keeps seat counts in sync with membership changes, and moves past-due organizations into a read-only state during dunning rather than deleting data.

## Design system — "Helio"

A dark-first, dense product UI — not a marketing site.

| Token | Hex | Use |
|---|---|---|
| `graphite` | `#14161A` | app background |
| `surface` | `#1C1F26` | cards, panels |
| `line` | `#2A2F38` | borders, dividers |
| `text` | `#E7E9EE` | primary text |
| `muted` | `#9BA3B0` | secondary text |
| `iris` | `#6C5CE7` | primary accent / CTA |
| `positive` | `#2FBF71` | active, paid, success |
| `warning` | `#E0A526` | past-due, seat limit |
| `danger` | `#E5484D` | destructive, canceled |

Typography: **Inter Tight** for headings, **Inter** for body copy, **JetBrains Mono** for IDs, keys, and amounts. No gradients, no glassmorphism, no shadow-heavy cards — depth comes from borders and a single step of surface elevation. The marketing site may use light mode; the application itself is always dark.

## Routes

```
/                                marketing (light mode)
/pricing
/login  /signup
/onboarding                      create first organization
/[orgSlug]                       dashboard
/[orgSlug]/projects
/[orgSlug]/settings/general
/[orgSlug]/settings/members      invite, role change, remove
/[orgSlug]/settings/billing      plan, seats, portal link, invoices
/[orgSlug]/settings/audit        filterable audit log
/invite/[token]                  accept invite
/api/webhooks/stripe
```

## Conventions

- Server Components by default; `"use client"` only where interactivity requires it.
- Mutations go through Server Actions, validated with Zod at the boundary. `org_id` is always derived server-side from the session and slug — never trusted from the client.
- Every mutation writes a corresponding `audit_events` row in the same transaction.

## Build State

Fresh contributors and fresh Claude Code sessions should read this section first to know where to resume, and update it at the end of every session.

**Phase 1 — Foundation**
- [x] `create-next-app`, TypeScript strict, Tailwind + Helio tokens, shadcn/ui init (Next.js 16 — the current stable major at scaffold time; App Router conventions are unchanged from 15)
- [x] Supabase project, auth (magic link + Google) — schema/auth wired; Google OAuth also needs a client ID/secret configured in the Supabase Auth dashboard before it'll actually redirect
- [x] Migration 001: orgs, memberships, invites, plans, subscriptions, projects, audit_events (`supabase/migrations/`, applied to the `helio` schema)
- [x] RLS policies + `has_org_role()` helper, plus a `create_organization()` RPC so org creation is atomic
- [x] `tests/rls.spec.ts` — cross-tenant isolation suite (do not skip). Type-checks and skips gracefully without credentials; run for real with `SUPABASE_SERVICE_ROLE_KEY` set in `.env.local` (see Prerequisites)

**Phase 2 — Tenancy & RBAC**
- [x] Onboarding: create org, become owner (`/onboarding`, slug auto-generated with collision retry, redirects existing members straight to their org)
- [x] Org switcher + `[orgSlug]` layout with membership guard (guard is just the `organizations` RLS SELECT policy — a non-member gets a 404, not a 403, since the row is invisible to them)
- [x] Members page: invite by email, accept flow, role change, remove — `invite_member`/`accept_invite`/`update_member_role`/`remove_member` RPCs, each auditing itself in the same transaction. Invites log to the server console when `RESEND_API_KEY` is unset instead of emailing
- [x] `assertRole()` server guard + UI permission gating — DB (RLS + RPC checks) is still the layer of record; `assertRole()` and the hidden/disabled controls are UX, not the security boundary
- [x] Audit log page with filters (action, date range via query params)

Two authorization rules the permission matrix implies but doesn't spell out, encoded in the RPCs: granting the `owner` role is treated as an ownership transfer and requires the caller to already be an owner (an admin can't self-promote), and removing an `owner` likewise requires the caller to be an owner (an admin can't orphan the org by removing its owner).

Verified: clean `tsc`/`lint`/`build`, and the dev server correctly 307s `/onboarding` and `/invite/[token]` to `/login` (with `?next=` preserved) when signed out. Full authenticated-flow testing (create org → invite → accept → role change) needs either a real magic-link sign-in or `SUPABASE_SERVICE_ROLE_KEY` — not run live in this session for the same reason `tests/rls.spec.ts` isn't (no service role key available, and deliberately not fabricating `auth.users` rows via raw SQL against a project shared with other live apps).

**Phase 3 — Billing**
- [ ] Plans + Stripe products/prices, pricing page
- [ ] Checkout session → subscription
- [ ] Webhook handler + signature verification + idempotency table
- [ ] Seat counting, seat-limit enforcement on invite
- [ ] Customer portal link, invoice list
- [ ] Dunning banner + `past_due` read-only mode

**Phase 4 — Polish & proof**
- [ ] Projects CRUD (thin — it exists so tenancy has something to isolate)
- [ ] Empty states, loading skeletons, error boundaries
- [ ] Playwright E2E: signup → create org → invite → subscribe → seat limit
- [ ] GitHub Actions: typecheck, lint, unit, RLS suite, E2E
- [ ] Architecture diagram, RLS write-up, and demo login in this README
- [ ] Deploy to Vercel; seed a demo organization with realistic data

## Prerequisites

`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are already set in `.env.local` (gitignored), pointing at the `helio` schema of the shared Supabase project described above — `npm run dev` works out of the box. Still to be provided, in `.env.local` (see `.env.local.example`):

- `SUPABASE_SERVICE_ROLE_KEY` — needed to run `npm run test:rls` (it creates and tears down throwaway auth users) and, later, the Stripe webhook handler. Not fetchable via the Supabase MCP server for security reasons; get it from Settings → API in the Supabase dashboard.
- A Google OAuth client ID/secret configured in Supabase Auth → Providers, so "Continue with Google" actually redirects (the code path is wired up but untested without it).
- A Stripe account in test mode (secret key, webhook signing secret) — Phase 3.
- A Resend API key with a verified sending domain — Phase 2 (invite emails).

## License

Not yet determined.
