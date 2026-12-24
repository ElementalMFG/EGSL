# Concept: Data foundation

- **Slug**: 001-data-foundation
- **Created**: 2026-12-24
- **Recommended option**: B — minimal core schema plus reviewed import

## Options

### Option A — Port the legacy schema
- **Sketch**: recreate the legacy 74-table design (or `OPTIMIZED-DATABASE-SCHEMA.md`) and fix the gaps.
- **Appetite**: large
- **Trade-offs**: familiar names; but carries invented tables (AI ops, BI, partitions) no v1 feature needs, against constitution X and II.
- **Rabbit holes**: reconciling 13 never-created tables and mismatched columns.

### Option B — Minimal core schema plus reviewed import (recommended)
- **Sketch**: a baseline with only what 001 and its direct dependants need: admin users and `is_admin()`, business settings/facts, equipment categories, equipment (with tracking type and pool quantity), serialized units, kits, an audit log, private storage policies. An import script produces a review CSV; only an approved CSV is seeded, from a file kept out of git.
- **Appetite**: medium
- **Trade-offs**: later features add their own tables by migration (as intended); some legacy fields are dropped until a feature needs them.
- **Rabbit holes**: parsing multi-item cells; deciding tracking type per line (defaults + owner review).

### Option C — Do nothing yet / start with the design system
- **Sketch**: build 002 first while waiting for the local database fix.
- **Appetite**: small
- **Trade-offs**: no data for anything; 001 is on the critical path for 004–016. The CI database job already works, so the local DB issue doesn't force this.

## Recommendation

Option B. It meets every goal with the least schema, follows constitution II (DB-first, Postgres functions, no ORM) and X (minimal), and unblocks the critical path.

## Out of Scope (for the recommended option)

- Reservations/availability tables (008), pricing rules (009), customers/orders/quotes (later features), AI tables (027+).
- Admin UI for inventory (007) and catalog pages (004).

## Assumptions to Validate

- The CI database job is an acceptable gate until the local pids fix lands.
- Prices stay out of git by default (O10).
- Settings marked `TODO(owner)` are acceptable until O1/O9 are answered.
