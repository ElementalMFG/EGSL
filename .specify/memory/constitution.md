# EG Sound & Lighting Platform Constitution

This constitution overrides every other practice document. `CLAUDE.md` and `docs/PLAN.md` refer to it.
Each `plan.md` Constitution Check, and each review, cites principles by number.

## Core Principles

### I. Gates are real checks (non-negotiable)

No step may print PASS unless a check that can fail backs it. CI is the only record of status.
Status documents, "COMPLETE" files and self-reported progress are forbidden.
_Why:_ the legacy project reported itself complete while it did not build.

### II. Make defects impossible in the database first

- Overlapping bookings are prevented by constraints, never by application checks alone.
- Every table has row-level security, and pgTAP tests cover it.
- There is one migration history (`supabase/migrations`). Committed migrations are never edited.
- Generated types (`types/database.ts`) are committed.
- No raw SQL outside migrations and database functions.

The booking engine lives in Postgres functions called through supabase-js. The project has no ORM.

### III. Test first (non-negotiable)

- Every task goes red, then green, then refactor.
- Every functional requirement and acceptance scenario has at least one test: Vitest, pgTAP, or
  Playwright with axe.
- Pricing and availability also need fast-check property tests. Booking also needs concurrency tests.
- Tests must fail without the change they prove.

### IV. One availability engine

Self-serve bookings, quote conversions, admin manual bookings, holds and repair or maintenance blocks
all write the single `reservations` table.

- **Serialized units:** `EXCLUDE USING gist (unit_id WITH =, blocked_period WITH &&)`.
- **Pooled items:** `SELECT … FOR UPDATE` plus a summed quantity check.
- `blocked_period` is the rental period widened by the category's turnaround buffer.
- Periods are `tstzrange` values in the business time zone.
- A kit reserves every component.
- Holds expire, and the expiry is enforced in SQL, not only by a scheduled job.

### V. Money is integer cents, priced on the server

Money is stored as `bigint` cents. Floats and the `money` type are forbidden, and lint plus
`scripts/check-migrations.mjs` enforce this. Prices come only from `lib/domain/pricing.ts`, using the
owner's rules. An amount sent by the browser is never trusted.

### VI. Paid state comes only from the Stripe webhook

- The webhook verifies the signature and is idempotent on a unique `stripe_event_id`.
- The Stripe API version is pinned in code and on the webhook endpoint.
- Off-session charges for damage or late returns need a stored agreement acceptance and an admin action.
- Agreements are versioned clickwrap: record `agreement_version`, `accepted_at`, IP and user agent.

### VII. Least-privilege access

- Admin checks go through `is_admin()`, keyed on `admin_users.user_id` → `auth.users`.
- Admin access requires MFA (the `aal2` claim) in both `proxy.ts` and RLS.
- Server code authenticates with `getClaims()`, never `getSession()`.
- The Supabase secret key is used only on the server, and only in these places: the payment webhook,
  admin server actions, the sign-in module, the route that runs timed jobs, and the payment return
  page. It is never in client code or `NEXT_PUBLIC_*`. A check fails when it is used anywhere else.
- Every server action and route handler checks who is calling, and validates input with Zod.
- Restricted gear is quote-only: Class 4 lasers, CO2/cryo, lifts, domes, stages, and anything that
  needs crew. First-time renters and bookings over the owner's threshold go through a vetting queue.

### VIII. Owner facts only; public-repository hygiene

- Never invent business facts: phone numbers, addresses, prices, policies, certifications, team
  members, testimonials, partner brands or client lists.
- A missing fact renders as a visible `TODO(owner): …` and blocks launch.
- The legacy **app's** copy is presumed invented unless the owner confirms it. `docs/rebuild/business-facts.md`
  (from the live site, named by the owner as the source) counts as owner-confirmed.
- No owner PII or private pricing goes in git. Secrets come from the environment, and gitleaks scans
  every commit and the full history.

### IX. Full coverage, traced, never silently cut

The scope is `docs/rebuild/requirements-register.md`: every legacy requirement (R-001…) and every
legacy feature (F-01…) in `docs/rebuild/legacy-app-inventory.md`.

- Every requirement maps to a feature spec in `docs/rebuild/backlog.md`, or is parked there with a
  reason.
- A spec lists the R-ids it satisfies.
- Dropping or deferring a requirement is an explicit, owner-visible change to the backlog.
- The legacy app is the model for pages, functions, flows, look and motion. Its code, invented facts and
  faults are not carried over.

### X. Current, native, minimal stack

- Prefer Claude Code-native and framework-native features.
- Each third-party service needs a stated reason and a v1 need.
- Keep versions current: Dependabot proposes weekly, after a release cooldown; majors go
  through a PR with an ADR when architecture changes.
- Spec Kit decides _what_; Superpowers decides _how_. No BMAD.

### XI. Gated merge, owner-only production

Agents plan, code, test, open PRs and fix CI. By the owner's standing permission (2026-12-30), the
agent also merges its own PRs and Dependabot PRs, only when every condition holds:

- All four required CI checks passed.
- The `reviewer` agent found nothing blocking.
- The merge is a squash, pinned to the head commit that passed (`--match-head-commit`).
- A Dependabot update is a patch or minor version. For a major version, the agent first tells the owner
  what changes and waits for an answer.

Only the owner approves feature specs, constitution amendments, production deploys, production
database migrations, live Stripe keys, DNS, deleting data or repositories, paid services, and changes
to the agent's own settings, hooks or CI workflows. A merge to `main` must never deploy to production
by itself.

The owner can withdraw this permission at any time, and the agent then stops merging.

_Why:_ the checks and the review decide whether code is sound. What can cost money, lose data or reach
customers stays with a person.

## Technology and quality constraints

Each `plan.md` Technical Context must conform to this section. Changing it requires an ADR in
`docs/decisions/`.

- **Runtime and language:** Node 26 LTS (`mise.toml`); TypeScript 6.0.x, strict, held below 6.1 (the
  typescript-eslint peer range), with no `any` and no `@ts-ignore`.
- **Framework:** Next.js 16 App Router (Turbopack, `proxy.ts`, async request APIs, `'use cache'`) and
  React 19 (Server Components first, Server Actions for writes, `<ViewTransition>`). Client state is
  URL state via nuqs; there is no global client store or client query cache unless a spec justifies one.
- **UI:** Tailwind 4 and shadcn/ui (Base UI). Motion for animation, respecting `prefers-reduced-motion`.
  WCAG 2.2 AA, axe-clean.
- **Data:** Supabase Postgres 17, local stack during the build; supabase-js plus database functions;
  Postgres full-text and trigram search; Supabase Storage with signed direct uploads for files over
  4.5 MB.
- **Auth:** Supabase Auth with asymmetric JWT signing keys and `getClaims()`. Customers sign in with
  Google, Apple, Microsoft, email and password, or an email link; admins with a password plus TOTP.
- **Payments:** hosted Stripe Checkout (full payment or deposit, card saved with consent), Stripe
  invoices for balances, and Radar.
- **Email:** Resend with `react-email` 6 templates.
- **Platform:** Vercel (Pro), with BotID, firewall rate limits, Analytics and Speed Insights. Sentry
  for errors. One idempotent sweep route for reminders and hold expiry.
- **Validation and config:** Zod 4 everywhere; React Hook Form for complex client forms; `lib/env.ts`
  validates the environment; `server-only` guards server modules.
- **AI (v2 phase):** Vercel AI SDK; model choice is an owner decision. Every AI action goes through
  the approval queue, and nothing AI-generated is published without review.
- **Budgets:** LCP < 2.5 s, CLS < 0.1, INP < 200 ms on mobile; API p95 < 500 ms.

## Development workflow and quality gates

| Step                         | Command                                                            | Gate                                                           |
| ---------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------- |
| Discovery (rebuild features) | `/speckit-assess-*` against the legacy repo, read-only             | `decide` returns `go`                                          |
| Specify                      | `/speckit-specify`                                                 | quality checklist passes; R-ids listed                         |
| Clarify                      | `/speckit-clarify` (mandatory)                                     | no `[NEEDS CLARIFICATION]` left; owner facts are `TODO(owner)` |
| Approve                      | owner                                                              | spec `**Status**: Approved`                                    |
| Plan                         | `/speckit-plan`                                                    | Constitution Check passes                                      |
| Tasks                        | `/speckit-tasks`, then `/speckit-analyze` (automatic)              | no CRITICAL findings                                           |
| Execute                      | `/speckit-sp-execute`                                              | coverage script exits 0; TDD per task; task review passes      |
| Converge and verify          | `/speckit-converge`, `npm run check` (plus `test:db` / `test:e2e`) | nothing unbuilt; checks green                                  |
| Review and finish            | `reviewer` agent, PR labelled `agent`                              | `REVIEW: PASS`; CI green; merged under XI                      |

- `/speckit-implement` is blocked; implementation goes through `/speckit-sp-execute`.
- There is one branch per feature (`NNN-name`) in a native worktree. Never push to `main`.
- At most three `agent` PRs may be open at once.
- Bugs follow this path: `/speckit-bug-assess`, then Superpowers systematic debugging with TDD, then
  `/speckit-bug-test`.

## Governance

Amend by PR with `/speckit-constitution`, and the owner approves. Versions follow semver:

- MAJOR: a principle is removed or redefined.
- MINOR: a principle is added.
- PATCH: wording changes only.

**Version**: 4.0.0 | **Ratified**: 2026-12-24 (owner approved by merging PR #1) | **Last Amended**: 2027-01-01
