# Implementation Plan: Data foundation

**Branch**: `001-data-foundation` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Summary

Create the platform's baseline database: one migration history, RLS on every table proven by pgTAP, an id-based admin check, settings and business facts as data with `TODO(owner)` tracking, a catalog model (categories, pooled and serialized equipment, units, kits), an audit trail, and storage buckets with signed-URL access. Add a dependency-free, repeatable import that turns the 2025 inventory sheet into an owner-review CSV and seeds only the approved copy. Add typed, fail-fast configuration and committed generated types. The CI database job is the gate while the workstation can't run containers ([research R1](./research.md)).

## Technical Context

**Language/Version**: TypeScript 6.0.3 (strict) on Node 26 LTS; SQL for Postgres 17

**Primary Dependencies**: Next.js 16.5.3, `@supabase/supabase-js` / `@supabase/ssr`, Zod 4, `server-only`; Supabase CLI 3.8 (dev)

**Storage**: Supabase Postgres 17 (local stack in dev and CI), Supabase Storage (two buckets)

**Testing**: pgTAP via `supabase test db`; Vitest 5 for the import parser and env validation (with fast-check for parser properties); `scripts/check-migrations.mjs`; `supabase db lint`

**Target Platform**: Vercel (later) + Supabase; development on Linux/WSL with CI on GitHub Actions

**Project Type**: web application (single Next.js project)

**Performance Goals**: not user-facing. Policies use `(select is_admin())` so it is evaluated once per statement; foreign-key columns are indexed.

**Constraints**: no local DB today (CI gate); no ORM (constitution II); integer cents (V); no emails or secrets in git; prices may be committed (O10).

**Scale/Scope**: about 100 equipment lines, 9 categories, a handful of admins.

## Constitution Check

_GATE: passed before Phase 0, and re-checked after Phase 1._

| Principle                              | How this plan complies                                                                                                                                            |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Gates are real checks               | pgTAP, migration lint and the stale-types diff run in CI; the RLS-everywhere test fails on any table without RLS.                                                 |
| II. DB-first, no ORM                   | All rules live in SQL: constraints, RLS, `security definer` functions with `set search_path = ''`. The app uses supabase-js only.                                 |
| III. Test-first                        | Every task pairs a failing pgTAP or Vitest test with its implementation (tasks.md).                                                                               |
| IV. One availability engine            | Only the capability is added (`btree_gist`, units, pool quantity). Booking rules stay in 008.                                                                     |
| V. Integer cents, priced on the server | `price_cents bigint`; `check-migrations.mjs` bans float and money types.                                                                                          |
| VI. Paid state from the webhook        | Not touched.                                                                                                                                                      |
| VII. Least privilege                   | Admin by `auth.uid()` **and** MFA (`aal2`) in `is_admin()`; `grant_admin` callable by the service role only; the secret key is server-only through `server-only`. |
| VIII. Owner facts only                 | Settings are seeded from business-facts.md; everything else is `TODO(owner)`, listed by `launch_readiness()`.                                                     |
| IX. Full coverage, traced              | All row-001 R-ids and F-ids are mapped in spec.md and the checklist.                                                                                              |
| X. Current, native, minimal            | No xlsx dependency (native zip and zlib); only the tables this feature needs.                                                                                     |
| XI. Human merge                        | Delivered as a PR labelled `agent`; the owner merges.                                                                                                             |

No violations, so Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-data-foundation/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/ (inventory-review-csv.md, env.md, db-functions.md)
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
supabase/
├── migrations/
│   ├── <ts>_baseline_extensions_and_helpers.sql   # btree_gist, set_updated_at, audit_log + audit_row
│   ├── <ts>_admin.sql                             # admin_users, is_admin (aal2), grant_admin, audit_log policy
│   ├── <ts>_catalog.sql                           # categories, equipment, units, kits, kit_items + RLS + audit triggers
│   ├── <ts>_settings.sql                          # business_settings, launch_readiness (reads equipment, so after catalog)
│   └── <ts>_storage.sql                           # buckets + storage.objects policies
├── seed/
│   ├── 10-settings.sql                            # business facts + TODO(owner) keys
│   ├── 15-categories.sql                          # the nine category slugs
│   └── 20-inventory.sql                           # generated from data/inventory/approved.csv (empty until approved)
├── tests/database/
│   ├── 000_rls_everywhere.test.sql                # exists
│   ├── 005_helpers.test.sql
│   ├── 015_categories_seed.test.sql
│   ├── 010_admin_and_roles.test.sql
│   ├── 020_settings_and_readiness.test.sql
│   ├── 030_catalog_constraints.test.sql
│   ├── 040_audit.test.sql
│   ├── 050_storage.test.sql
│   └── 060_seed_idempotency.test.sql
└── config.jsonc                                   # seed paths → ./seed/*.sql
data/inventory/
├── review.csv                                     # generated
└── approved.csv                                   # owner-approved (later)
scripts/inventory/
├── xlsx.ts            # dependency-free sheet reader
├── parse.ts           # pure parsing and defaults (tested)
├── build-review.ts    # npm run inventory:review
└── build-seed.ts      # npm run inventory:seed
scripts/admin-grant.ts # npm run admin:grant -- <email>
lib/env/schema.ts, lib/env/server.ts, lib/env/client.ts   # the constitution's `lib/env.ts`, split so next.config and scripts can validate without `server-only`
lib/supabase/server.ts, lib/supabase/client.ts, lib/supabase/admin.ts   # typed clients (admin = secret key, server-only)
types/database.ts      # generated, committed
tests/{inventory,env,admin,supabase,data,storage}/*.test.ts, tests/fixtures/inventory/approved.sample.csv
.github/workflows/ci.yml   # DB job: keep storage-api; stale-types diff; placeholder env for build
```

**Structure Decision**: single Next.js project at the repository root (as bootstrapped). Database code lives only in `supabase/`, and import tooling in `scripts/inventory/`.

## Complexity Tracking

None.
