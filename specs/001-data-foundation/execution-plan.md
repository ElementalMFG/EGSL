# Data foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A protected, tested database with the catalog, settings and audit schema, a repeatable owner-reviewed inventory import, and typed configuration that fails fast.

**Architecture:** All access rules live in Postgres (RLS, constraints, `security definer` functions with an empty search path), proven by pgTAP. Import tooling is plain TypeScript run by Node 26 and writes committed CSV and SQL files. The app reaches the database only through typed supabase-js clients.

**Tech Stack:** Supabase Postgres 17 and CLI 3.8, pgTAP, TypeScript 6.0.3, Node 26, Next.js 16.5.3, Zod 4, Vitest 5, fast-check 5.

**Spec:** `specs/001-data-foundation/spec.md` (with `plan.md`, `data-model.md`, `research.md`, `contracts/`)

## Global Constraints

- "Every table has row-level security, and pgTAP tests cover it." "Committed migrations are never edited." "No raw SQL outside migrations and database functions." No ORM.
- "Every task goes red, then green, then refactor." "Tests must fail without the change they prove."
- "Money is stored as `bigint` cents. Floats and the `money` type are forbidden."
- Admin checks go through `is_admin()`, keyed on `admin_users.user_id` → `auth.users`, and require the `aal2` claim. Policies call `(select public.is_admin())`.
- The Supabase secret key is never used in client code or `NEXT_PUBLIC_*`.
- "Never invent business facts." "A missing fact renders as a visible `TODO(owner): …`". No owner emails or other PII in git. Prices may be committed (O10).
- TypeScript strict, "no `any` and no `@ts-ignore`". No new npm dependencies.
- Supabase's default privileges grant everything to `anon`, `authenticated` and `service_role`. Every migration first revokes all on its new tables (and `execute` on its new functions, also from `public`), then grants what data-model.md lists. `service_role` gets `select` only on the tables in this feature, and nothing that writes `audit_log`.
- Migrations are created with `npx supabase migration new <name>`; `node scripts/check-migrations.mjs` must pass. Local stack only.
- Legacy repository is read-only. Never open `.env*` or `.history/`.
- Commits: `git add` and `git commit` as separate commands, explicit pathspecs, message ending `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. No `cd <dir> &&` prefix. Never push.

## Review Focus

- `.env.local` copied from `.env.example` leaves optional keys blank (`STRIPE_SECRET_KEY=`): blank means "not set", so the app starts (Task 5).
- The owner edits the CSV in Excel, which adds a BOM, CRLF line endings and `TRUE`/`FALSE`: the seed builder accepts it with the same output (Task 9).
- An approved file with only a header, or an item with no quantity: refused with the row named, never a silent retirement of the whole catalog (Task 9).
- An admin edits a setting, then seeds run again: the edit survives (Task 4).
- Someone switches an item that has units to `pooled`: refused, so units are never orphaned (Task 3).

---

### Task 1: Tooling setup

**Covers:** T001, T002, T004
**Agent:** general-purpose

**Files:**

- Modify: `supabase/config.jsonc`, `package.json`, `vitest.config.mts`, `tsconfig.json`
- Create: `types/database.ts`
- Test: `tests/env/server-only-alias.test.ts`

**Interfaces:**

- Produces: scripts `inventory:review`, `inventory:seed`, `admin:grant`; type `Database` from `@/types/database`; `.ts` import extensions allowed, so files run by Node can import each other.

- [ ] **Step 1: Failing test** `imports server-only without throwing under Vitest`: `await expect(import('server-only')).resolves.toBeDefined()`. Run `npx vitest run tests/env/server-only-alias.test.ts`; expect FAIL with the "cannot be imported from a Client Component module" error.
- [ ] **Step 2:** alias `server-only` to `node_modules/server-only/empty.js` in `vitest.config.mts`; rerun, expect PASS.
- [ ] **Step 3:** set `db.seed.sql_paths` to `["./seed/*.sql"]`. Add scripts `inventory:review` = `node scripts/inventory/build-review.ts`, `inventory:seed` = `node scripts/inventory/build-seed.ts`, `admin:grant` = `node --env-file-if-exists=.env.local scripts/admin-grant.ts`. Add `"allowImportingTsExtensions": true` to `tsconfig.json`.
- [ ] **Step 4:** write the placeholder `types/database.ts`: `export type Database` with an empty `public` schema (Tables, Views, Functions, Enums, CompositeTypes) and a header comment saying `npm run db:types` regenerates it.
- [ ] **Step 5:** `npm run typecheck` and `npm run lint` pass. Commit.

### Task 2: Helpers, audit log and the admin check

**Covers:** T005, T006, T007, T009
**Agent:** test-engineer (step 1), then db-architect

**Files:**

- Create: `supabase/migrations/<ts>_baseline_extensions_and_helpers.sql`, `supabase/migrations/<ts>_admin.sql`
- Test: `supabase/tests/database/005_helpers.test.sql`, `supabase/tests/database/010_admin_and_roles.test.sql`

**Interfaces:**

- Produces: trigger functions `public.set_updated_at()`, `public.set_updated_by()`, `public.audit_row(<pk columns>)`; tables `audit_log`, `admin_users`; `public.is_admin() returns boolean`; `public.grant_admin(user_email text) returns uuid`.

- [ ] **Step 1: Failing pgTAP**, committed on its own. Each file runs in `begin … rollback`. Impersonate with `set local role authenticated` plus `set_config('request.jwt.claims', '{"sub":"<uuid>","role":"authenticated","aal":"aal2"}', true)`; test users are inserted into `auth.users` with `@example.com` addresses.
  - 005: `btree_gist` is in schema `extensions`; on a scratch table, `set_updated_at` and `set_updated_by` set their columns (`updated_by` = the JWT `sub`); `audit_row` is `security definer` with `search_path=""` and records a two-column key as `a:b`; `anon`, `authenticated` and `service_role` have no `insert`, `update`, `delete` or `truncate` on `audit_log`; none of them can execute the trigger functions directly.
  - 010: `is_admin()` is true for a member at `aal2`; false for a member at `aal1`, a member with no `aal` claim, a non-member at `aal2`, and `anon`; a non-member whose JWT `email` equals an admin's is false; `anon` and `authenticated` can execute `is_admin`; only `service_role` can execute `grant_admin`; `grant_admin` twice returns the same id and leaves one row; an unknown email raises `no auth user with that email`, an unconfirmed or shared email is refused too, and no message contains the address; `grant_admin` writes one `audit_log` insert row; a non-admin reads zero rows of `admin_users` and `audit_log`, an admin reads them.
- [ ] **Step 2:** `npx supabase test db`; expect both files to fail because the objects are missing.
- [ ] **Step 3:** write the baseline migration per data-model.md (`audit_log`, Functions, Extensions). `grant_admin` matches email case-insensitively.
- [ ] **Step 4:** write the admin migration per data-model.md (`admin_users`, `is_admin`, `grant_admin`, the `audit_log` admin-select policy, the `audit_row('user_id')` trigger).
- [ ] **Step 5:** `npx supabase db reset`, then `npm run test:db`; all pass. Regenerate `types/database.ts` with `npm run db:types`. Commit.

### Task 3: Catalog schema, access rules and audit

**Covers:** T008, T010, T011
**Agent:** test-engineer (step 1), then db-architect

**Files:**

- Create: `supabase/migrations/<ts>_catalog.sql`
- Test: `supabase/tests/database/030_catalog_constraints.test.sql`, `supabase/tests/database/040_audit.test.sql`

**Interfaces:**

- Consumes: Task 2's functions.
- Produces: tables `equipment_categories`, `equipment`, `equipment_units`, `kits`, `kit_items` exactly as in data-model.md.

- [ ] **Step 1: Failing pgTAP**, committed on its own.
  - 030: `anon` sees active and not inactive or retired categories, equipment, kits, and only the `kit_items` of active kits; `anon` and a non-admin fail to insert, update or delete on all five tables (either `42501` or zero rows affected, with the row proven unchanged); a non-admin reads zero `equipment_units`; an `aal2` admin can insert, update and delete in all five; an `aal1` admin cannot. One rejection case per check in data-model.md: slug and import-key format, `tracking`, `booking_mode`, `price_cents` −1, `price_period` `week`, price without a period, pooled without a quantity, pooled with −1, serialized with a quantity, unit `status`, duplicate unit label per item, `kit_items.quantity` 0. Inserting a unit for a pooled item is refused; switching an item with units to `pooled` is refused; deleting an item with units is refused. No `truncate` privilege for `anon`, `authenticated` or `service_role` on any of the five.
  - 040: insert, update and delete on `equipment` each write exactly one `audit_log` row with the acting admin's id, the action, and the right old and new rows; `kit_items` records `<kit_id>:<equipment_id>`; a non-admin reads zero rows; direct `insert`, `update` and `delete` on `audit_log` raise `42501` for `anon`, `authenticated` and `service_role`; every public table except `audit_log` has an `audit_row` trigger (queried from `pg_trigger`, so a future table without one fails).
- [ ] **Step 2:** `npx supabase test db`; expect failures from missing tables.
- [ ] **Step 3:** write the migration: tables, checks, foreign-key indexes, RLS and policies, grants, `audit_row` and `set_updated_at` triggers, and the two serialized-only triggers.
- [ ] **Step 4:** `npx supabase db reset`, `npm run test:db`; all pass. `npm run db:types`. Commit.

### Task 4: Settings, readiness and static seeds

**Covers:** T024, T025, T026, T040, T023
**Agent:** test-engineer (step 1), then db-architect

**Files:**

- Create: `supabase/migrations/<ts>_settings.sql`, `supabase/seed/10-settings.sql`, `supabase/seed/15-categories.sql`
- Test: `supabase/tests/database/020_settings_and_readiness.test.sql`, `supabase/tests/database/015_categories_seed.test.sql`

**Interfaces:**

- Consumes: `is_admin()`, `audit_row()`, `set_updated_at()`, `set_updated_by()`, `equipment`.
- Produces: `business_settings`; `public.launch_readiness() returns table(item text, reason text)`; `public.public_settings() returns table(key text, value jsonb)`; seeded category slugs for Task 9.

- [ ] **Step 1: Failing pgTAP**, committed on its own.
  - 020: keys `Contact.Phone`, `.phone` and `contact phone` are refused; `anon` and a non-admin get only the `is_public and status = 'set'` keys and values, through `public_settings()`, and cannot read the table; a non-admin's insert, update and delete change nothing; an `aal2` admin's update works, sets `updated_by`, and writes one audit row; the seeded keys, statuses and `is_public` flags equal the data-model.md list exactly, and every `todo_owner` value is `"TODO(owner)"`; `launch_readiness()` returns every `todo_owner` key, plus `inventory` / `not approved` once all equipment is retired inside the test; it reports a required key with no row as `missing`; it refuses a non-admin with `42501`, and `anon` cannot execute it; after an admin edit, re-running one seed row's `insert … on conflict (key) do nothing` leaves the edit in place.
  - 015: the table's `(slug, name, sort_order, active)` rows equal the 15 in data-model.md.
- [ ] **Step 2:** `npx supabase test db`; expect both to fail.
- [ ] **Step 3:** write the migration per data-model.md. `launch_readiness()` gates on `is_admin()`.
- [ ] **Step 4:** write `10-settings.sql`: name, tagline, mission, vision, value, Facebook and Instagram verbatim from `docs/rebuild/business-facts.md`, with `on conflict (key) do nothing`. Write `15-categories.sql` as an upsert with `is distinct from`.
- [ ] **Step 5:** `npx supabase db reset`, `npm run test:db`; all pass. `npm run db:types`. Commit.

### Task 5: Validated configuration and typed clients

**Covers:** T027, T028, T029, T030, T031
**Agent:** test-engineer (step 1), then general-purpose

**Files:**

- Create: `lib/env/schema.ts`, `lib/env/server.ts`, `lib/env/client.ts`, `lib/supabase/server.ts`, `lib/supabase/client.ts`, `lib/supabase/admin.ts`
- Modify: `next.config.ts`
- Test: `tests/env/env.test.ts`, `tests/supabase/clients.test.ts`

**Interfaces:**

- Produces: `type EnvSource = Record<string, string | undefined>`; `parseEnv(source: EnvSource): ServerEnv`; `parseClientEnv(source: EnvSource): ClientEnv`; `serverEnv` from `lib/env/server.ts`; `clientEnv` from `lib/env/client.ts`; `createServerSupabase(): Promise<SupabaseClient<Database>>`; `createBrowserSupabase(): SupabaseClient<Database>`; `createAdminSupabase(): SupabaseClient<Database>`.

- [ ] **Step 1: Failing Vitest**, committed on its own.
  - env: a full valid source parses; each required key in contracts/env.md, when missing and when blank, throws a message containing `Invalid configuration: <KEY>:`; two bad keys are both named; a malformed URL and a wrong prefix are refused, and the message does not contain the sentinel value `leak-me-123`; blank optional keys parse as `undefined`; valid `sk_test_`-style prefixes parse (build the strings by concatenation, so the secret scan stays quiet); `next.config.ts` throws on import when `SUPABASE_SECRET_KEY` is missing (`vi.stubEnv`, `vi.resetModules`).
  - clients: each factory returns a client (mock `next/headers` for the server one); `expectTypeOf` shows each is `SupabaseClient<Database>`; the source of `lib/supabase/admin.ts` and `lib/env/server.ts` imports `server-only`; `lib/supabase/client.ts` imports neither `lib/env/server` nor `SUPABASE_SECRET_KEY`; the admin client has `persistSession` and `autoRefreshToken` off.
- [ ] **Step 2:** run both files; expect FAIL on missing modules.
- [ ] **Step 3:** implement per contracts/env.md. `next.config.ts` imports `./lib/env/schema.ts` and calls `parseEnv(process.env)`. Check the current `@supabase/ssr` cookie API in its docs, and Next's `cookies()` guide in `node_modules/next/dist/docs/`.
- [ ] **Step 4:** both files pass; `npm run typecheck`, `npm run lint` and `npm run build` pass; `SUPABASE_SECRET_KEY= npm run build` fails naming the key. Commit.

### Task 6: Admin bootstrap script

**Covers:** T012, T013
**Agent:** test-engineer (step 1), then general-purpose

**Files:**

- Create: `scripts/admin-grant.ts`
- Test: `tests/admin/admin-grant.test.ts`

**Interfaces:**

- Consumes: `parseEnv` from `../lib/env/schema.ts`; the `grant_admin` function.
- Produces: `runAdminGrant(argv: string[], deps: { rpc: (email: string) => Promise<{ error: { message: string } | null }>; log: (line: string) => void; logError: (line: string) => void }): Promise<number>` (the exit code). The client is created only when the file is run directly, with `createClient` from supabase-js, because `lib/supabase/admin.ts` is `server-only`.

- [ ] **Step 1: Failing Vitest**, committed on its own: one email calls `rpc` once with it and returns 0; output shows `o***@example.com` and never `owner@example.com`; no argument, two arguments, or a non-email returns 1 without calling `rpc`; an `rpc` error returns 1 and prints the message with the address masked if present; the source has no `fs` import.
- [ ] **Step 2:** run it; expect FAIL on the missing module. Implement; expect PASS.
- [ ] **Step 3:** against the local stack, `npm run --silent admin:grant -- nobody@example.com` exits 1 with `no auth user with that email`. Commit.

### Task 7: Storage buckets and private links

**Covers:** T034, T035, T036, T037
**Agent:** test-engineer (step 1), then db-architect (step 3), then general-purpose (step 4)

**Files:**

- Create: `supabase/migrations/<ts>_storage.sql`, `lib/storage/private-files.ts`
- Test: `supabase/tests/database/050_storage.test.sql`, `tests/storage/private-files.test.ts`

**Interfaces:**

- Consumes: `createAdminSupabase()`, `is_admin()`.
- Produces: `createPrivateFileUrl(path: string, expiresIn = 300): Promise<string>`.

- [ ] **Step 1: Failing tests**, committed on their own. pgTAP: `equipment-images` has `public = true` and `private-files` has `public = false`; for `anon`, a non-admin and an `aal1` admin, inserting into either bucket raises `42501`, and selecting, updating or deleting `private-files` objects touches zero rows; an `aal2` admin can do all four in both. Vitest (admin client mocked): the default expiry is 300, a given expiry is passed through, the bucket is `private-files`, and a storage error throws.
- [ ] **Step 2:** run both; expect FAIL.
- [ ] **Step 3:** write the migration: insert the buckets, and add `storage.objects` policies scoped by `bucket_id` and `(select public.is_admin())`. `npx supabase db reset`, `npm run test:db` pass. Commit.
- [ ] **Step 4:** implement `private-files.ts` with `import 'server-only'`; Vitest passes. Commit.

### Task 8: Spreadsheet to review file

**Covers:** T014, T015, T016, T017, T018, T019
**Agent:** test-engineer (step 1), then general-purpose

**Files:**

- Create: `scripts/inventory/xlsx.ts`, `scripts/inventory/csv.ts`, `scripts/inventory/parse.ts`, `scripts/inventory/build-review.ts`, `data/inventory/source/eg-2025-inventory.xlsx`, `data/inventory/review.csv`
- Modify: `eslint.config.mjs`
- Test: `tests/inventory/xlsx.test.ts`, `tests/inventory/parse.test.ts`, `tests/inventory/review-file.test.ts`, `tests/fixtures/inventory/build-workbook.ts`

**Interfaces:**

- Produces: `type SheetRow = { row: number; cells: Record<string, string> }` and `readSheet(file: Buffer): SheetRow[]` (xlsx.ts); `COLUMNS`, `formatCsv(rows: readonly (readonly string[])[]): string`, `parseCsv(text: string): string[][]` (csv.ts, RFC 4180); `ReviewRow` (the contract's columns), `parseInventory(rows: SheetRow[]): { rows: ReviewRow[]; embeddedHeadings: { row: number; text: string }[] }`, `priceToCents(raw: string): number | null` (parse.ts).

- [ ] **Step 1: Failing Vitest**, committed on its own.
  - xlsx: shared strings (including rich-text runs), inline strings, numbers, multi-line cells, XML entities, empty cells omitted.
  - parse: `'4\n6'` splits against two names; unequal line counts give `split-mismatch` rows with blank quantity and price; `priceToCents('12.29')` is `1229`, `'400'` is `40000`, `'0.1'` is `10`, `'repair'` and `'1.234'` are `null`; the flag, embedded-heading and default rules in contracts/inventory-review-csv.md and research R6, one case each; `(bolt)` and `(pin)` rows are all `truss`; duplicate names in a category get keys ending `-2`; rows sort by category then name by code unit; fast-check: any input order gives identical CSV output, and no item line is dropped.
  - review-file, on the real sheet: 94 rows and 6 embedded headings; category counts equal the sheet's; `SM58` is `microphones`, `pooled`, 6, 1000 cents; `230 watt Sharpy 7R beam` is `lighting`, 28, 7500; `Midas DL32` has `repair` and `no-price`; `W/ 360° projections` has `package` and is `quote_only`; no row has `split-mismatch`; the committed `review.csv` equals a fresh build.
- [ ] **Step 2:** run them; expect FAIL on missing modules.
- [ ] **Step 3:** implement `xlsx.ts` (zip central directory, `inflateRawSync`), `csv.ts` and `parse.ts`. Extend the ESLint `parseFloat` rule's `files` to `scripts/inventory/**`.
- [ ] **Step 4:** copy `/home/dylan/projects/EG Sound and Lighting/docs/EG 2025 INVENTORY.xlsx` to the source path. First check its `docProps` for personal names; if there are any, stop and report instead of committing it. Implement `build-review.ts` (optional first argument: input path; prints row, heading and flag counts).
- [ ] **Step 5:** `npm run inventory:review` twice, then `git diff --exit-code data/inventory/review.csv` after staging. All tests, lint and typecheck pass. Commit.

### Task 9: Approved file to seed

**Covers:** T020, T021, T022, T032
**Agent:** test-engineer (step 1), then general-purpose

**Files:**

- Create: `scripts/inventory/build-seed.ts`, `supabase/seed/20-inventory.sql`
- Test: `tests/inventory/build-seed.test.ts`, `tests/data/no-mock-data.test.ts`, `tests/fixtures/inventory/approved.sample.csv`, `tests/fixtures/inventory/approved.sample.sql`, `supabase/tests/database/060_seed_idempotency.test.sql`

**Interfaces:**

- Consumes: `COLUMNS`, `parseCsv` from `scripts/inventory/csv.ts`; the seeded category slugs.
- Produces: `buildSeed(csv: string): string`; `EMPTY_SEED: string` (the commented file used when there is no approved file).

SQL shape, in this order, fixed so the hand-written fixture and the generator agree: a header comment; a comment listing skipped `package` rows; one multi-row `insert into public.equipment (import_key, category_id, name, tracking, pool_quantity, booking_mode, price_cents, price_period, needs_photo, status)` selecting from `values` joined to `equipment_categories` on slug, with `on conflict (import_key) do update … where (…) is distinct from (…)`; one `insert into public.equipment_units (equipment_id, label, status) … on conflict (equipment_id, label) do nothing`, so an admin's later status change survives; an update that retires units numbered above the approved quantity; an update that retires equipment whose key is absent and is not already retired. The fixture SQL is the exact format authority.

- [ ] **Step 1: Failing tests**, committed on their own. The sample CSV has a pooled item, a two-unit serialized item, a serialized `repair` item with no price, a name containing `'`, and a `package` row, all with `sample-` keys.
  - build-seed: output for the sample equals `approved.sample.sql`; the same CSV with a BOM, CRLF and `TRUE`/`FALSE` gives identical output; an unknown column, a missing column, each invalid value, a duplicate key, a remaining `split-mismatch`, a non-package row without a quantity, and a header-only file each throw naming the row or column; the SQL inlined in 060 equals the fixture file.
  - 060: applies the inlined SQL twice; row counts, `updated_at` values and the `audit_log` count are the same after the second run; the `sample-` rows match the CSV; the repair item's unit is `repair`; an item inserted beforehand and absent from the file still exists as `retired`; a unit an admin set to `retired` stays `retired`.
  - no-mock-data: `20-inventory.sql` equals `buildSeed(approved.csv)`, or `EMPTY_SEED` when there is none; `approved.csv` differs from the sample; seed files contain no `(555)` or `lorem`; every `todo_owner` row in `10-settings.sql` has the value `TODO(owner)`. Prove the phone check fails on a temporary seed containing `(555) 555-0100`.
- [ ] **Step 2:** run them; expect FAIL on the missing module (060 may already pass, since it tests the hand-written SQL against the schema; prove it fails by removing the `is distinct from` clause temporarily).
- [ ] **Step 3:** implement `build-seed.ts` with `--input` and `--output` (defaults in T022); run it to write the empty `20-inventory.sql`.
- [ ] **Step 4:** Vitest, `npx supabase db reset`, `npm run test:db`, lint and typecheck pass. Commit.

### Task 10: Final types and documentation

**Covers:** T033, T038
**Agent:** general-purpose

**Files:**

- Create: `docs/rebuild/inventory-import.md`
- Modify: `types/database.ts`, `.env.example`

- [ ] **Step 1:** `npx supabase db reset`, `npm run db:types`; the file has all eight tables and the three callable functions, and a second run gives no diff.
- [ ] **Step 2:** update the `.env.example` comments: which keys are required now and which arrive with 005 and 011/012, blank meaning "not set".
- [ ] **Step 3:** document, for the owner first: open `review.csv`, what each column and flag means, save the corrected copy as `data/inventory/approved.csv`, run `npm run inventory:seed`; keys never change after the first approval; how to change quantities later. Then the admin bootstrap: no emails in git, and admin actions need MFA, which arrives in 006.
- [ ] **Step 4:** `npm run format:check` and `npm run typecheck` pass. Commit.

### Task 11: CI and final verification

**Covers:** T003, T039
**Agent:** general-purpose (only after the owner unlocks `.github/workflows/`)

**Files:**

- Modify: `.github/workflows/ci.yml`

- [ ] **Step 1:** in the database job, remove `storage-api` from the `-x` list (and `postgres-meta` if type generation needs it). After the tests, generate types to a temporary file and `diff` it with `types/database.ts`; on a mismatch fail, and upload the generated file as an artifact.
- [ ] **Step 2:** add job-level `env` with obvious non-secret placeholders for the four required keys to `checks` and `e2e`.
- [ ] **Step 3:** run the CI database commands locally with the same `-x` list, and prove the types diff fails on an edited copy.
- [ ] **Step 4:** `npm run check`, `npm run test:db`, `npm run test:e2e` and the quickstart scenarios pass. Commit.
