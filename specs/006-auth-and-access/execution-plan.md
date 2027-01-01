# Sign-in and accounts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** the operator opens the admin area safely and gets back in after losing a phone; customers sign in by email, password, Google, Apple or Microsoft in at most two steps; nobody learns who has an account.

**Architecture:** Supabase Auth keeps passwords, sessions and code apps. `lib/auth/service.ts` is the only code that talks to it, on the server. Postgres functions decide rights, limits and jobs. We send every email. `proxy.ts`, each page and RLS check who is asking.

**Tech Stack:** Next.js 16.5.3, React 19, `@supabase/ssr` 0.12, `@supabase/supabase-js` 2.121, Postgres 17, Zod 4, `react-email` 6 (new), Vitest 5, fast-check, pgTAP, Playwright with axe.

**Spec:** `specs/006-auth-and-access/spec.md` (with `plan.md`, `research.md`, `data-model.md`, `contracts/pages.md`, `contracts/env.md`)

## Global Constraints

- "Every task goes red, then green, then refactor." "Tests must fail without the change they prove."
- "Admin checks go through `is_admin()`". "Server code authenticates with `getClaims()`, never `getSession()`." "Every server action and route handler checks who is calling, and validates input with Zod."
- The secret key: "only on the server, and only in these places: the payment webhook, admin server actions, the sign-in module, the route that runs timed jobs, and the payment return page."
- "Every table has row-level security, and pgTAP tests cover it." "Committed migrations are never edited." "No raw SQL outside migrations and database functions."
- No page, email, log line or time tells a stranger whether an address has an account (FR-013). No address, code, link or password in logs, jobs or `email_log` (FR-025).
- Every flow works without scripts, Apple excepted. WCAG 2.2 AA. Parts, tokens and frames of 002 only; no raw colours.
- "Never invent business facts." A missing one shows `TODO(owner)` on pages and is left out of emails.
- TypeScript strict, no `any`, no `@ts-ignore`. New package: `react-email` only.
- Test people use `@example.test` addresses. Nothing leaves this computer.
- Read the matching guide in `node_modules/next/dist/docs/` before using a Next.js API.
- `.claude/settings.json` and `.claude/hooks/` are not edited; `.github/workflows/ci.yml` only in Task 17 with the owner's unlock.
- Commits: `git add` and `git commit` as separate commands, explicit pathspecs, no `cd <dir> &&` prefix, never push.

## Review Focus

- Two tabs: the code is used in one while the other still shows the field: the other goes on to the destination (Tasks 9, 10).
- A code pasted with spaces or a dash, or typed on a phone that fills it in by itself (Task 8).
- The back button after signing out: no page of the account or admin area shows again (Tasks 6, 9).
- An address with capitals or spaces around it is the same person everywhere (Tasks 2, 3, 5).
- The admin's phone has the wrong time: the message says what to check (Task 8).

---

### Task 1: Settings and the harness for the real flows

**Covers:** T001, T002, T003, T004
**Agent:** general-purpose

**Files:** modify `lib/env/schema.ts`, `.env.example`, `specs/001-data-foundation/contracts/env.md`, `playwright.config.ts`, `scripts/setup-dev.sh`, `supabase/config.jsonc`, `package.json`; create `playwright.accounts.config.ts`, `e2e/accounts/support/{mail,people,totp}.ts`, `provider.mjs`, `e2e/accounts/smoke.spec.ts`; test `tests/env/env.test.ts`, `tests/repo/auth-config.test.ts`, `tests/e2e-support/totp.test.ts`

**Interfaces, produces:** `serverEnv.AUTH_HASH_KEY`, `JOBS_SECRET`, `MAILPIT_URL?`, `AUTH_PROVIDERS: ('google'|'azure'|'apple')[]`, `TURNSTILE_SECRET_KEY?`, `TRUST_PROXY_HEADER?`; `clientEnv.NEXT_PUBLIC_APPLE_CLIENT_ID?`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY?`; `totp(secret: string, at?: Date): string`; `lastMail(to: string, kind?: string): Promise<{ subject, text, html }>`; `makePerson({ confirmed, password }): Promise<{ id, email, password }>`; `npm run test:accounts`.

- [ ] Failing tests for every line of contracts/env.md, for the values of T003 in `supabase/config.jsonc`, and for the published vectors of RFC 6238.
- [ ] Implement. The accounts run builds into its own folder with its own port, takes the local stack's keys from `supabase status` without printing them, and stops with a clear sentence when the stack is not running.
- [ ] `smoke.spec.ts`: the stack answers, a direct password call is refused with `captcha_failed`, the mail catcher answers.
- [ ] Restart the stack with the new settings; `npm run test:db`, `npm test` and `npm run test:accounts` pass. Commit.

### Task 2: Customers

**Covers:** T005, T006
**Agent:** db-architect

**Files:** create `supabase/migrations/*_customers.sql`, `supabase/tests/database/070_customers.test.sql`; modify `types/database.ts`

**Interfaces, produces:** `public.customers`; `public.session_is_live() returns boolean`; `public.audit_changes()` (trigger, arguments as `audit_row()`; `old_row` and `new_row` hold `{"changed": [names]}`).

- [ ] Failing pgTAP test, migration, types, `npm run test:db`, commit.

### Task 3: Events, limits and the pause

**Covers:** T007, T008
**Agent:** db-architect

**Files:** create `supabase/migrations/*_sign_in_gates.sql`, `supabase/tests/database/080_sign_in_gates.test.sql`; modify `supabase/seed/10-settings.sql`, `types/database.ts`

**Interfaces, produces** (service role only):

- `sign_in_gate(p_kind text, p_address_hash bytea, p_user_id uuid, p_ip inet, p_mark_hash bytea) returns table (decision text, event_id bigint)`: `ok` or `paused`; the event is written as `open` and counts as wrong until its result is known
- `sign_in_result(p_event_id bigint, p_result text, p_user_id uuid, p_device text, p_mark_hash bytea) returns boolean`: true for a new device
- `email_gate(p_kind text, p_address_hash bytea, p_ip inet, p_strict boolean) returns text`: `ok`, `quiet` (send nothing, same screen) or `used_up`
- `clean_up_sign_in() returns void`
- `auth_sends_nothing(event jsonb) returns jsonb`, executable by `supabase_auth_admin` only, and its `auth.hook.send_email` entry in `supabase/config.jsonc`

- [ ] Failing pgTAP test, migration, types, `npm run test:db`, commit.

### Task 4: Jobs and the email log

**Covers:** T011, T012
**Agent:** db-architect

**Files:** create `supabase/migrations/*_jobs.sql`, `supabase/tests/database/100_jobs.test.sql`; modify `types/database.ts`

**Interfaces, produces** (service role only): `enqueue_job(p_kind text, p_key text, p_payload jsonb, p_at timestamptz default now()) returns bigint` (null when the key exists; also callable from other functions), `claim_jobs(p_limit int, p_id bigint default null) returns setof jobs` (with an id: only that job, for work somebody waits for), `finish_job(p_id bigint, p_try int, p_error text) returns text` (new state; changes nothing when another try has taken over), `retry_job(p_id bigint)` (admins), `log_email(p_kind text, p_user_id uuid, p_result text, p_provider_id text) returns int` (sent today).

- [ ] Failing pgTAP test, migration, types, `npm run test:db`, commit.

### Task 5: Admin rights that hold

**Covers:** T009, T010, T013
**Agent:** db-architect

**Files:** create `supabase/migrations/*_admin_sessions.sql`, `supabase/tests/database/090_admin_sessions.test.sql`, `tests/db/parallel.test.ts`; modify `supabase/tests/database/010_admin_and_roles.test.sql` and others that act as an admin, `package.json`, `types/database.ts`

**Interfaces, consumes:** `enqueue_job()` (Task 4), `sign_in_gate()` (Task 3). **Produces:** `my_access() returns text`; `register_admin_session(p_user uuid, p_session uuid, p_factor uuid) returns boolean`; `touch_admin_session() returns boolean`; `use_app_code(p_factor uuid, p_code_hash bytea) returns boolean`; `record_fresh_code(p_session uuid, p_factor uuid) returns boolean`; `change_customer_email(p_user uuid, p_old_address text, p_actor uuid) returns void`; `grant_admin(user_email text) returns table (user_id uuid, setup_code text)`; `revoke_admin(p_user uuid)`, `reset_admin_apps(p_user uuid) returns text` (the new set-up code); `accept_setup_code(p_user uuid, p_session uuid, p_code text) returns boolean`; `add_admin_app(p_user uuid, p_session uuid, p_factor uuid, p_name text)`, `remove_admin_app(p_user uuid, p_factor uuid)`.

- [ ] Failing pgTAP tests: one per condition of research R3 and per fact that `register_admin_session()` checks (data-model.md). A test helper `tests.as_admin()` makes a registered session, and the older tests use it.
- [ ] Migration. Set-up codes: 12 characters without look-alikes, from `gen_random_bytes`; only the hash is kept.
- [ ] `tests/db/parallel.test.ts` with real connections (T013). All of `npm run test:db` passes. Commit.

### Task 6: Small helpers, then the server module and the guard

**Covers:** T014, T015, T016, T017, T018, T019
**Agent:** test-engineer (failing tests), then general-purpose

**Files:** create `lib/auth/{next,visitor,password,common-passwords,seal,device,access,service,types}.ts`, `proxy.ts`; modify `eslint.config.mjs`; remove `lib/supabase/client.ts`; test `tests/auth/*.test.ts`, `tests/supabase/clients.test.ts`

**Interfaces, produces:** those of contracts/pages.md, and

- `visitorOf(headers: Headers): { ip: string }`; `checkPassword(password: string, email: string): 'short' | 'long' | 'common' | 'address' | null`; `seal(value: unknown, ttlSeconds: number): string`, `unseal<T>(text: string, schema: ZodType<T>): T | null`; `describeDevice(userAgent: string | null): string`
- `lib/auth/service.ts`: `signInWithPassword`, `requestCode(kind: 'sign_in' | 'sign_up' | 'reset')`, `signInWithCode`, `signInWithLink`, `setPassword`, `startProvider`, `finishProvider`, `signOut(scope: 'this' | 'others' | 'all')`, `verifyAppCode`, `startApp`, `confirmApp`. Each returns `{ ok: true, … } | { ok: false, reason: 'wrong' | 'paused' | 'used_up' | 'old_link' | 'down' | … }` and never throws for these.

- [ ] Failing tests, implementation, `npm run check`, commit.

### Task 7: Emails and the job runner

**Covers:** T020, T021, T022, T023
**Agent:** test-engineer (failing tests), then general-purpose

**Files:** create `emails/`, `lib/email/send.ts`, `lib/jobs/{run,kinds}.ts`, `app/api/jobs/tick/route.ts`, `scripts/jobs-tick.ts`; modify `package.json`; test `tests/email/`, `tests/jobs/`

**Interfaces, produces:** `sendEmail` and `runDueJobs` of contracts/pages.md; `EMAIL_KINDS`, the 16 of FR-023.

- [ ] Failing tests, implementation. The controller looks at every email as a picture, at phone and desktop width. `npm run check`, commit.

### Task 8: The operator gets in, and back in

**Covers:** T024, T025, T026, T027, T028, T029, T030
**Agent:** test-engineer (failing flows), then ui-builder

**Files:** create `components/auth/{password-form,password-field,code-field}.tsx`, `lib/auth/actions.ts`, `app/(site)/(auth)/login/page.tsx`, `login/admin/page.tsx`, `app/admin/` (layout, error, loading, page, `team/page.tsx`), `scripts/admin-reset.ts`, `docs/runbooks/admin-lockout.md`; modify `scripts/admin-grant.ts`; test `e2e/accounts/{admin,admin-recovery,direct-calls}.spec.ts`, `tests/admin/`

- [ ] Failing flows, then the pages in the order of tasks.md. `npm run test:accounts` and `npm run check` pass. The controller compares `/login` and `/admin` with the old app. Commit.

### Task 9: Signing in with an email, and the header

**Covers:** T031, T032, T033
**Agent:** test-engineer (failing flows), then ui-builder

**Files:** create `components/auth/{email-form,account-menu}.tsx`, `app/(site)/(auth)/login/code/page.tsx`, `auth/confirm/page.tsx`; modify `login/page.tsx`, `app/(site)/layout.tsx`, `app/not-found.tsx`, `components/shell/site-footer.tsx`; test `e2e/accounts/email.spec.ts`

- [ ] Failing flows, pages, both browser runs pass (the speed and jump tests of 002 too, because the header changes). Commit.

### Task 10: Passwords

**Covers:** T034, T035, T036
**Agent:** test-engineer (failing flows), then ui-builder

**Files:** create `app/(site)/(auth)/signup/page.tsx`, `reset-password/page.tsx`, `components/auth/signup-form.tsx`, `reset-form.tsx`; test `e2e/accounts/{password,disclosure}.spec.ts`

- [ ] Failing flows, pages, commit.

### Task 11: Protection

**Covers:** T037, T039
**Agent:** test-engineer (failing flows), then general-purpose

**Files:** create `lib/auth/robots.ts`, `components/auth/robot-check.tsx`, `app/(site)/(auth)/auth/signed-out-everywhere/page.tsx`; test `e2e/accounts/protection.spec.ts`, `tests/auth/robots.test.ts`

- [ ] Failing flows, implementation, commit.

### Task 12: Account page and customer search

**Covers:** T038, T040, T041
**Agent:** test-engineer (failing flows), then ui-builder

**Files:** create `app/(site)/customer/page.tsx`, `app/admin/customers/page.tsx`, their parts in `components/auth/`; test `e2e/accounts/account.spec.ts`

- [ ] Failing flows, pages, commit.

### Task 13: Google, Apple and Microsoft

**Covers:** T042, T043
**Agent:** test-engineer (failing flows), then general-purpose

**Files:** create `components/auth/provider-buttons.tsx`, `app/auth/callback/route.ts`; test `e2e/accounts/providers.spec.ts`, `tests/auth/providers.test.ts`

- [ ] Failing flows, implementation, commit.

### Task 14: The checks of 002 on the new pages

**Covers:** T044
**Agent:** ui-builder

**Files:** modify `e2e/support/pages.ts`, `e2e/support/settings-server.mjs`, and what the checks find

- [ ] Every suite of `npm run test:e2e` passes on every new page. Commit.

### Task 15: Beside the old app

**Covers:** T045
**Agent:** general-purpose

**Files:** create `specs/006-auth-and-access/legacy-parity.md`

- [ ] Compare, record, fix what is worse, commit.

### Task 16: Steps, times and the ways back

**Covers:** T046, T048
**Agent:** test-engineer (T046); the controller (T048)

**Files:** create `e2e/accounts/speed.spec.ts`; modify `docs/runbooks/admin-lockout.md`

- [ ] Measure, carry out the three ways back from the text, note minutes, commit.

### Task 17: CI, pictures and papers

**Covers:** T047, T049
**Agent:** the controller

**Files:** modify `.github/workflows/ci.yml` (unlock), `docs/rebuild/backlog.md`, `docs/rebuild/architecture.md`; approved pictures

- [ ] The owner sees the new pages; pictures from CI; every check green.
