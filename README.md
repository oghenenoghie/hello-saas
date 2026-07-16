# Helio — Multi-Tenant B2B SaaS Platform

Helio is a production-grade reference implementation of a multi-tenant B2B SaaS product. It exists to demonstrate the three things every SaaS company's take-home or system-design interview screens for: modeling multi-tenancy without leaking data across tenants, taking money reliably, and enforcing roles and permissions correctly.

> A production-grade multi-tenant SaaS foundation: organizations, seat-based Stripe billing, role-based access control, and Postgres row-level security that provably isolates tenants.

## Status

Phase 1 (Foundation) is implemented: the Next.js app scaffold, Helio design tokens, shadcn/ui primitives, Supabase auth wiring, migration 001, RLS policies, and the RLS test suite. What's not done yet is provisioning the actual Supabase/Stripe/Resend projects — see [Prerequisites](#prerequisites) and [Build State](#build-state) below for the current checklist. A Claude Code skill describing the full project context lives at [`.claude/skills/helio-saas-platform/SKILL.md`](.claude/skills/helio-saas-platform/SKILL.md) and should be consulted before generating any code for this project, to keep schema, conventions, and design tokens consistent across sessions.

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
- [x] `create-next-app`, TypeScript strict, Tailwind + Helio tokens, shadcn/ui init
- [x] Supabase auth code (magic link + Google OAuth, SSR client/server/admin/middleware) — wired but **not yet connected to a live project**; needs the credentials in [Prerequisites](#prerequisites)
- [x] Migration 001: orgs, memberships, invites, projects, audit_events (`supabase/migrations/0001_init_schema.sql`)
- [x] RLS policies + `has_org_role()` helper (`supabase/migrations/0002_rls_policies.sql`)
- [x] `tests/rls.spec.ts` — cross-tenant isolation suite (do not skip). Written and passes typecheck/lint; **cannot run until a live Supabase project exists** (`npm run test:rls`)

**Phase 2 — Tenancy & RBAC**
- [ ] Onboarding: create org, become owner
- [ ] Org switcher + `[orgSlug]` layout with membership guard
- [ ] Members page: invite by email (Resend), accept flow, role change, remove
- [ ] `assertRole()` server guard + UI permission gating
- [ ] Audit log page with filters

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

To get this project running, the following need to be provisioned:

- A Supabase project (URL, anon key, service role key)
- A Stripe account in test mode (secret key, webhook signing secret)
- A Resend API key with a verified sending domain

## License

Not yet determined.
