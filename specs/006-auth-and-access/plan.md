# Implementation Plan: Sign-in and accounts

**Branch**: `006-auth-and-access` | **Date**: 2027-01-01 | **Spec**: [spec.md](./spec.md)

## Summary

Supabase Auth keeps passwords, sessions, providers and code apps. One server module of ours talks to it; the browser never does. The database decides who is an admin, counts tries and holds the jobs. We send every email ourselves. The trial the spec asks for (FR-029) was run first and passed ([research R1](./research.md)).

## Technical Context

**Language/Version**: TypeScript 6.0.3 (strict) on Node 26; SQL (Postgres 17)

**Primary Dependencies**: Next.js 16.5.3 (`proxy.ts`, Server Actions, Cache Components), React 19, `@supabase/ssr`, `@supabase/supabase-js`, `resend`, Zod 4, the parts of 002. New: `react-email` 6 (named in the constitution)

**Storage**: Supabase Postgres, local stack; 8 new tables ([data-model.md](./data-model.md))

**Testing**: pgTAP; Vitest 5 with fast-check; Playwright with axe, and a second configuration against the real local service

**Target Platform**: as 002; Node runtime on the server

**Project Type**: web application (single Next.js project)

**Performance Goals**: pages within the limits of 002; an answer to a form under 1 second at the 95th percentile, the wait of research R7 included

**Constraints**: works without scripts (Apple excepted); WCAG 2.2 AA; no address, code or password in logs; one CI file changes, with the owner's unlock

**Scale/Scope**: 11 pages, 2 routes, 13 emails; one operator, a few hundred customers a year

## Constitution Check

_GATE: passed before Phase 0, and re-checked after Phase 1._

| Principle                   | How this plan complies                                                                                                                                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Gates are real checks    | The flows run against the real service. A test lists every page, route and action without a guard, and every table without a rule.                                                                                    |
| II. Database first          | Admin rights, limits, the last admin and single jobs are decided in functions with locks. New migrations only; RLS and pgTAP for each table.                                                                          |
| III. Test first             | Each task pair starts with a failing test. Same-moment tests for tries, jobs and the last admin.                                                                                                                      |
| IV, V, VI                   | Not touched.                                                                                                                                                                                                          |
| VII. Least privilege        | `is_admin()` becomes stricter: `aal2` and a session our server registered. `getClaims()` only. The secret key in `lib/auth/service.ts` and the job route, allowed by version 4.0.0; a lint rule refuses it elsewhere. |
| VIII. Owner facts only      | Contact details in pages and emails come from the settings; missing ones show `TODO(owner)` on pages and are left out of emails. Admin addresses never enter git.                                                     |
| IX. Full coverage, traced   | R-ids are in the spec; R-121, R-131, R-347 and R-352 stay in row 033.                                                                                                                                                 |
| X. Current, native, minimal | One new package, named in the constitution. Turnstile approved by the owner on 2027-01-01.                                                                                                                            |
| XI. Gated merge             | One PR labelled `agent`; the CI change needs the owner's unlock.                                                                                                                                                      |

No violations, so Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/006-auth-and-access/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
├── contracts/ (pages.md, env.md)
├── checklists/requirements.md
├── tasks.md            # /speckit-tasks
└── execution-plan.md   # /speckit-sp-execute
```

### Source Code (repository root)

```text
proxy.ts
app/
├── (site)/(auth)/login, login/code, login/admin, signup, reset-password, auth/confirm, auth/signed-out-everywhere
├── (site)/customer/page.tsx
├── auth/callback/route.ts
├── admin/layout.tsx, error.tsx, loading.tsx, page.tsx, team/, customers/
└── api/jobs/tick/route.ts
components/auth/            # forms, provider buttons, password field, code field, account menu
lib/
├── auth/                   # service, access, next, visitor, device, password, seal, actions
├── email/                  # send, templates/
├── jobs/                   # run, kinds
├── env/schema.ts           # + contracts/env.md
└── supabase/               # client.ts goes
emails/                     # react-email templates
supabase/migrations/        # customers; events and gates; admin; jobs and emails
supabase/tests/database/    # 070 to 110
supabase/config.jsonc       # confirmations, TOTP, 12 characters, 8 digits, robot check
scripts/admin-grant.ts, admin-reset.ts, jobs-tick.ts
e2e/accounts/, playwright.accounts.config.ts
docs/runbooks/admin-lockout.md
.github/workflows/ci.yml    # + the part "accounts" (owner's unlock)
```

**Structure Decision**: the existing single project. Everything that touches the service stands in `lib/auth`.

## Order of work

1. Rules in the database: customers, events, gates, admin, jobs.
2. The module, `proxy.ts`, emails, the job runner.
3. Admin sign-in, set-up and Team (US1, US5), because 007 waits for it.
4. Email sign-in (US2), then passwords (US3).
5. Limits, history and alerts on the pages (US6); account page (US7).
6. Providers (US4).
7. Whole flows, look, pictures, the written way back.

## Risks

| Risk                                                      | Answer                                                                            |
| --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| The hosted service behaves differently from the local one | trial repeated in 018, listed in the quickstart                                   |
| The stricter `is_admin()` breaks tests of 001             | one pgTAP helper makes a registered admin session; the old tests use it           |
| Shared limits make browser tests disturb each other       | each test has its own address and visitor; the accounts tests run with one worker |
| The header reads the session on every page                | its own `<Suspense>`; public pages stay cached; the speed test of 002 guards it   |
| Apple cannot be proven yet                                | behind its switch; everything else is independent of it                           |
