# Idea Intake: Data foundation for the rebuilt platform

- **Slug**: 001-data-foundation
- **Created**: 2026-12-24
- **Source**: repo path `docs/rebuild/backlog.md` row 001; legacy references (read-only) under `/home/dylan/projects/EG Sound and Lighting/`
- **Type**: new-capability

## Idea (as captured)

> `001-data-foundation`: baseline schema, RLS + pgTAP, `is_admin()`, generated types, `lib/env.ts`, owner-facts config, inventory import from the xlsx via a review CSV (prices stay out of git until O10 is answered; the DB gate runs in CI until the workstation pids fix lands, PLAN §4.0). Covers R-047 (schema), R-135, R-152, R-163, R-164, R-178, R-236, R-245, R-250. Replaces F-05, F-06, F-96, F-102, F-104.

## Restated

Give the new platform one trustworthy database (a single migration history with access rules on every table, tested automatically), a typed configuration layer, a home for the business's own facts and settings, and a repeatable, owner-reviewed way to load the real 2025 equipment inventory.

## Origin & Context

- **Raised by**: the rebuild backlog (owner-approved scope, ADR 0002; constitution principle IX).
- **Trigger**: the legacy app has 74 tables, 13 used but never created, mismatched columns, an admin check keyed on email/id mismatch, mock data in customer pages, and an inventory parse that misfiled items (legacy-app-inventory §2, §6). Every later feature (004–016) depends on this one.

## First-Glance Unknowns

- O10: may prices be committed to the public repo? (default: no)
- O4: owner corrections to the review CSV (needed for the real-data seed, not to build the import).
- O1/O9: timezone, business hours, admin emails and alert recipients (settings can hold `TODO(owner)` until answered).
