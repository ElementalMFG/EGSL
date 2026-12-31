# Quickstart: validate the data foundation

## Prerequisites

- Node 26 (`mise install`), `npm ci`.
- Local database: `npx supabase start` (`scripts/setup-dev.sh` checks the container engine). The CI job "Migrations, RLS and pgTAP (clean local stack)" is the merge gate.

## Scenarios

1. **Access rules and roles:** `npx supabase db reset && npm run test:db`. All pgTAP files in `supabase/tests/database/` pass: RLS everywhere; anon, customer and admin cases; the email-spoof case; storage buckets; seed idempotency; `launch_readiness()`.
2. **Inventory review:** `npm run inventory:review`. Expect `data/inventory/review.csv` to account for all 100 item lines (94 item rows; 6 lines are section headings), with flags as in [the review contract](contracts/inventory-review-csv.md). Run it again; `git diff --exit-code data/inventory/review.csv` shows no change.
3. **Seed from an approved file:** run `npm run inventory:seed -- --input tests/fixtures/inventory/approved.sample.csv --output /tmp/seed-check.sql`, load it into a reset database, and never copy the fixture to `data/inventory/approved.csv`. Expect catalog rows equal to the fixture. Run both commands again; the counts are unchanged.
4. **Settings and readiness:** as admin, `select * from launch_readiness();` lists every `TODO(owner)` key, every required key with no row (`missing`), and "inventory not approved" while no item is active. Anyone but an admin signed in with MFA gets an error.
5. **Configuration:** unset `SUPABASE_SECRET_KEY` and run `npm run build`. It fails with `Invalid configuration: SUPABASE_SECRET_KEY: …` and prints no values.
6. **Types:** after a schema change, the CI database job fails until `types/database.ts` is regenerated (`npm run db:types`, or download the CI artifact).
