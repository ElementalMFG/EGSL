# Tasks: Sign-in and accounts

**Input**: design documents in `specs/006-auth-and-access/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Tests**: required (constitution III). Each implementation task follows a failing test that proves it.

**Format**: `- [ ] T### [P?] [US#?] Description with file path`

## Phase 1: Setup

- [x] T001 [P] Write failing Vitest tests in `tests/env/env.test.ts` for every rule of contracts/env.md: length of the two secrets, `MAILPIT_URL` refused and `RESEND_API_KEY` with `EMAIL_FROM` required on an `https` site, known providers only, Apple's id with `apple`, both Turnstile keys or none, none of the secrets in the client schema
- [x] T002 Add the settings of contracts/env.md to `lib/env/schema.ts`, `.env.example` and `specs/001-data-foundation/contracts/env.md`, and placeholders where tests and previews build (`playwright.config.ts`, `scripts/setup-dev.sh`)
- [x] T003 Set `supabase/config.jsonc`: confirmations on, TOTP on, 12 characters, current password required, codes of eight digits for one hour, the site's address `http://localhost:3000`, the robot check on with Cloudflare's published always-fails test secret, one confirmation for a changed address, the Microsoft provider from the environment for the stand-in of research R12; prove in `tests/repo/auth-config.test.ts` that these values stand there
- [x] T004 Set up the account flows (research R12): `playwright.accounts.config.ts`, the script `test:accounts`, and in `e2e/accounts/support/` the helpers `mail.ts` (read the catcher), `people.ts` (make people, admins and sessions), `totp.ts` (RFC 6238, checked against its published values) and `provider.mjs` (the stand-in provider)

## Phase 2: Foundational (blocks all stories)

### Rules in the database

- [x] T005 [P] Write failing pgTAP tests in `supabase/tests/database/070_customers.test.sql`: a row appears only when an address is confirmed, for every way of signing in, and follows a changed address; nothing is readable once the session is gone; `password_set_at` is not writable by the person; a person reads and changes only their own allowed columns; the audit log holds names of changed columns and no values (FR-014, FR-018)
- [x] T006 Write the migration for `customers` and `audit_changes()` in `supabase/migrations/` (data-model.md customers.id, customers.email, customers.name, customers.phone, customers.company, customers.news_consent_at; research R13) and run `npm run db:types`
- [x] T007 [P] Write failing pgTAP tests in `supabase/tests/database/080_sign_in_gates.test.sql`: five wrong tries pause one visitor and address for 15 minutes and nobody else; 50 in an hour pause every browser without a mark; a marked browser has its own count; an `open` try counts as wrong and is closed by its own id; the same cap per person for app codes; known and unknown addresses get the same result; email limits per address, kind, visitor and day; only own events are readable; old rows go the send-email hook does nothing and only the service may call it (FR-016, FR-017, FR-028, US6)
- [x] T008 Write the migration for `sign_in_events`, `browser_marks`, `sign_in_gate()`, `sign_in_result()`, `email_gate()`, `clean_up_sign_in()`, `auth_sends_nothing()` with its entry in `supabase/config.jsonc`, and the settings of data-model.md in `supabase/migrations/` and `supabase/seed/10-settings.sql` (data-model.md sign_in_events.kind, sign_in_events.result, sign_in_events.address_hash, sign_in_events.ip, sign_in_events.device, browser_marks.mark_hash)
- [x] T009 [P] Write failing pgTAP tests in `supabase/tests/database/090_admin_sessions.test.sql` and adapt `010_admin_and_roles.test.sql` through one helper: every condition of `is_admin()` alone makes it false (no second factor, no membership, set-up open, session not registered, over 12 hours, over 2 hours unused, session gone); every value of `my_access()`; a row without `setup_done_at` gives nothing; `register_admin_session()` refuses each missing fact of data-model.md; set-up belongs to the session that gave the code and ends the person's others; set-up codes end after an hour or five wrong tries; an app code works once; removing an app ends its sessions; only apps added through our page count; adding, removing and resetting each use up one fresh code; the last finished admin stays, also when the auth user is deleted; `launch_readiness()` names what is missing (FR-002, FR-019, FR-020, US1, US5)
- [x] T010 Write the migration for `admin_setup`, `admin_apps`, `admin_sessions`, the new `is_admin()`, `my_access()`, `grant_admin()` and the other admin functions of data-model.md in `supabase/migrations/` (data-model.md admin_setup.code_hash, admin_setup.expires_at, admin_setup.tries, admin_setup.accepted_session_id, admin_sessions.factor_id, admin_sessions.fresh_code_at, admin_apps.factor_id, admin_apps.name, admin_sessions.session_id, admin_sessions.started_at, admin_sessions.last_used_at; research R3)
- [x] T011 [P] Write failing pgTAP tests in `supabase/tests/database/100_jobs.test.sql`: one key makes one job, due rows only, pauses of research R10, `failed` after the last, a stuck job comes back after its lock, admins read and nobody writes (FR-024)
- [x] T012 Write the migration for `jobs`, `email_log`, `enqueue_job()`, `claim_jobs()` and `finish_job()` in `supabase/migrations/` (data-model.md jobs.kind, jobs.key, jobs.payload, jobs.state, jobs.locked_until, email_log.result)
- [x] T013 Write failing tests with real parallel connections in `tests/db/parallel.test.ts` (own script `test:db:parallel`, part of `test:db`): 20 wrong tries at once count as 20, two people confirming one address at once get one row between them, two admins removing each other leave one, two job runners never take the same job, parallel emails are counted 1 to N (SC-004, SC-006); then make them pass in the migrations of this feature

### The server module

- [x] T014 [P] Write failing Vitest tests in `tests/auth/next.test.ts` with fast-check and a list of known tricks: `safeNext()` returns only paths of this site (SC-008)
- [x] T015 [P] Write failing Vitest tests in `tests/auth/visitor.test.ts`, `password.test.ts`, `seal.test.ts` and `device.test.ts`: which header counts when, IPv6 as /64; 12 characters, 72 bytes, common ones and ones from the address refused, advice of the meter; a changed or old sealed value is refused; browser and system in words
- [x] T016 Implement `lib/auth/next.ts`, `visitor.ts`, `password.ts` with its list, `seal.ts` and `device.ts`
- [x] T017 [P] Write failing Vitest tests in `tests/auth/access.test.ts` and `tests/auth/guards.test.ts`: `requireUser()` and `requireAdmin()` for every value of `my_access()`; every page, route and `"use server"` function is on the public list or calls a guard; the secret key client is imported only in the places of constitution VII (FR-001, FR-003, FR-018)
- [x] T018 [P] Write failing Vitest tests in `tests/auth/service.test.ts`: every call carries the visitor's address; session cookies are `HttpOnly` and keep the choice of "Stay signed in" at renewal; an unconfirmed account with a provider's identity is made again before a code goes out; raw errors of the service become the sentences of contracts/pages.md; no address, code or password reaches the log; a service that is down gives its own result (FR-025, FR-027)
- [x] T019 Implement `lib/auth/service.ts`, `lib/auth/access.ts` and `proxy.ts` (research R4, R5), the lint rule in `eslint.config.mjs`, and remove `lib/supabase/client.ts` with its test
- [x] T020 [P] Write failing Vitest tests in `tests/email/`: every email of FR-023 in HTML and text has the site's look, the details from the settings or nothing, no text typed by a stranger and no advertising; both ways out; the count and both limits of research R11
- [x] T021 Add `react-email`, write `emails/` and `lib/email/send.ts` (research R2, R11)
- [x] T022 [P] Write failing Vitest tests in `tests/jobs/run.test.ts` and `tick.test.ts`: 100 jobs of which every third fails at first all end and nothing goes out twice; small batches stay well under the ten-minute lock; a job somebody waits for is claimed by its id; no address in errors; the route refuses a missing or wrong secret (SC-006, FR-024)
- [x] T023 Implement `lib/jobs/run.ts`, `lib/jobs/kinds.ts`, `app/api/jobs/tick/route.ts` and `scripts/jobs-tick.ts` (research R10)

## Phase 3: User Stories 1 and 5 - The operator gets in safely, and back in (P1)

**Goal**: 007 can build admin pages behind a door that holds.
**Independent test**: `npm run test:accounts -- admin`.

- [x] T024 [P] [US1] Write failing flows in `e2e/accounts/admin.spec.ts` for US1 scenarios 1 to 7: also by direct calls to the service, for a customer, a stranger, an admin without the code, a removed admin and one past the time limit, on every address under `/admin` (SC-002, SC-009); and in `e2e/accounts/direct-calls.spec.ts` the trial of research R1, kept as a test (FR-029)
- [x] T025 [P] [US5] Write failing flows in `e2e/accounts/admin-recovery.spec.ts` for US5 scenarios 1, 2 and 4, and a Vitest test for scenario 3 in `tests/admin/admin-reset.test.ts`
- [x] T026 [US1] Build the password form, the code field and the password field in `components/auth/`, and `/login` with its password part, "Stay signed in", "Forgot password?" and "Create an account" in `app/(site)/(auth)/login/page.tsx` (FR-004, FR-005, FR-006)
- [x] T027 [US1] Build `/login/admin` with its one next step (set-up code, two apps with QR code and key as text, app code) in `app/(site)/(auth)/login/admin/page.tsx`
- [x] T028 [US1] Build `app/admin/layout.tsx`, `error.tsx`, `loading.tsx` and the start page `page.tsx` with the admin frame of 002; the menu shows the entry of a page opened directly (FR-022)
- [x] T029 [US5] Build the Team page in `app/admin/team/page.tsx`: admins, apps, add, remove, reset, pauses and new devices (FR-016, FR-019)
- [x] T030 [US5] Extend `scripts/admin-grant.ts` with the set-up code, write `scripts/admin-reset.ts` and `docs/runbooks/admin-lockout.md`

## Phase 4: User Story 2 - A customer signs in with an email (P1)

**Independent test**: `npm run test:accounts -- email`.

- [x] T031 [P] [US2] Write failing flows in `e2e/accounts/email.spec.ts` for US2 scenarios 1 to 7, with scripts on and off, and for going back after signing out, typed text that is kept when the session ends, and the edge cases of cookies, the used-up allowance and the service being down; the return to the page before (FR-004); with and without "Stay signed in" (FR-005); no protected page before the address is confirmed, and links that are old or used (FR-010)
- [x] T032 [US2] Build the email part of `/login`, `/login/code` and `/auth/confirm` in `app/(site)/(auth)/` (FR-007)
- [x] T033 [US2] Fill `accountSlot` with `components/auth/account-menu.tsx`, write `lib/auth/keep-form.ts` and the route for signing out (research R14), in `app/(site)/layout.tsx` and `app/not-found.tsx`, add the footer link, and sign out on this device only (contracts/pages.md, US7 scenario 1)

## Phase 5: User Story 3 - A customer uses a password (P1)

**Independent test**: `npm run test:accounts -- password`.

- [x] T034 [P] [US3] Write failing flows in `e2e/accounts/password.spec.ts` for US3 scenarios 1 to 9 and `e2e/accounts/disclosure.spec.ts` for FR-013 and SC-003: same text, address and time for known and unknown addresses on every form
- [x] T035 [US3] Build `/signup` with its two screens in `app/(site)/(auth)/signup/page.tsx` (FR-008, FR-009, US7 scenario 3)
- [x] T036 [US3] Build `/reset-password` in `app/(site)/(auth)/reset-password/page.tsx` (FR-011)

## Phase 6: User Stories 6 and 7 - Protection and the account page (P2)

**Independent test**: `npm run test:accounts -- protection account`.

- [x] T037 [P] [US6] Write failing flows in `e2e/accounts/protection.spec.ts` for US6 scenarios 1 to 5, and in `tests/auth/robots.test.ts` for research R8
- [x] T038 [P] [US7] Write failing flows in `e2e/accounts/account.spec.ts` for US7 scenarios 1 to 4, US3 scenario 7 and the customer search of FR-021
- [x] T039 [US6] Add the robot check, the marks, and `/auth/signed-out-everywhere` in `app/(site)/(auth)/auth/signed-out-everywhere/page.tsx`
- [x] T040 [US7] Build the account page in `app/(site)/customer/page.tsx`: name, ways to sign in, password, last 20 sign-ins, sign out everywhere else, first steps (FR-015)
- [x] T041 [US7] Build the customer search in `app/admin/customers/page.tsx` (FR-021)

## Phase 7: User Story 4 - Google and Microsoft (P2; Apple postponed by the owner on 2027-01-01)

**Independent test**: `npm run test:accounts -- providers`.

- [x] T042 [P] [US4] Write failing flows in `e2e/accounts/providers.spec.ts` for US4 scenarios 1 to 5 with the stand-in provider, also one that claims another person's address (US3.8), and `tests/auth/providers.test.ts` for the switch and the warning 30 days ahead
- [x] T043 [US4] Build the provider buttons in `components/auth/provider-buttons.tsx` and `app/auth/callback/route.ts` (research R9, FR-012)

## Phase 8: Finish

- [ ] T044 [P] Add every new page to `e2e/support/pages.ts` for the checks of 002 (accessibility, widths, keyboard, reduced motion, links), with stand-in answers in `e2e/support/settings-server.mjs`; fix what they find (FR-026, SC-007)
- [x] T045 Compare the new pages side by side with the old app's `/login`, `/signup`, `/reset-password`, `/customer` and `/admin`, write the result into `specs/006-auth-and-access/legacy-parity.md`, and fix what is worse
- [x] T046 Measure: the steps of SC-001, and answers under 1 second at the 95th percentile with the wait of research R7, in `e2e/accounts/speed.spec.ts`; and guessing of emailed codes from many IPv6 addresses by direct calls (research R1)
- [ ] T047 Add the part `accounts` (with `npm run test:db:parallel` in front) to `.github/workflows/ci.yml` (owner's unlock; delete the unlock afterwards)
- [x] T048 Carry out the three ways back of US5 by the written text with a clock and note the result in `docs/runbooks/admin-lockout.md` (SC-005); run quickstart.md from start to finish
- [ ] T049 Take the approved pictures of the new pages from CI after the owner has seen them; update `docs/rebuild/backlog.md` ("From 006") and `docs/rebuild/architecture.md`

## Dependencies

- Phase 1, then Phase 2. In Phase 2 the migrations run in order (T006, T008, T010, T012), then T013; T014 to T018, T020 and T022 can be written beside them.
- Phase 3 needs T019; its set-up needs no customer pages. Phase 4 needs Phase 3's fields and `/login`. Phases 5, 6 and 7 need Phase 4 and are independent of each other.
- Phase 8 last. T047 before the pull request leaves draft.

## Parallel examples

- T005, T007, T009 and T011 (one test file each); T014, T015, T017, T018, T020 and T022.
- After Phase 4: T034, T037, T038 and T042.

## Strategy

First the door for the operator (Phases 1 to 3): it lets 007 start. Then the email way in, which is also everybody's way back. The rest adds comfort.
