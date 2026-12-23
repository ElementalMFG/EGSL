# EG Sound & Lighting platform

Website and rental-booking system for EG Sound & Lighting, a regional audio, lighting, staging and
event-production company. The plan, decisions and scope are in `docs/PLAN.md`; read the section for
your task before starting. CI is the only status: never write "COMPLETE" or status documents.

@AGENTS.md

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript 5.9 (pinned: typescript-eslint supports <6.1) ·
Tailwind 4 + shadcn/ui · Supabase (local stack via Docker) · Stripe Checkout · Resend · Zod 4 ·
TanStack Query 5 · Zustand 5 · Vitest 5 · Playwright + axe · fast-check · pgTAP.

Next 16 differences that matter here: `proxy.ts` replaces `middleware.ts` (Node runtime only);
`params`, `searchParams`, `cookies()` and `headers()` are async; `next lint` is gone (use `npm run lint`).

## Commands

| Task                                 | Command                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| Dev server                           | `npm run dev`                                                                  |
| Local database                       | `npx supabase start` / `npx supabase stop`; reset with `npx supabase db reset` |
| All checks (what CI runs, minus E2E) | `npm run check`                                                                |
| Unit and hook tests                  | `npm test`                                                                     |
| Database tests                       | `npx supabase test db` and `npx supabase db lint`                              |
| E2E + accessibility                  | `npm run test:e2e`                                                             |
| New migration                        | `npx supabase migration new <name>`                                            |
| DB types                             | `npm run db:types`                                                             |

## Folder map

`app/` routes · `components/` (`ui/` is shadcn) · `lib/domain/` pricing and availability (pure,
heavily tested) · `lib/payments/` Stripe · `lib/supabase/` clients · `supabase/migrations`,
`supabase/tests/database` · `e2e/` Playwright · `tests/` Vitest outside `lib` · `docs/specs/` one spec
per feature · `docs/decisions/` ADRs · `content/` page copy (MDX/JSON).

## Domain rules (enforced by DB constraints, tests and review)

- **One availability table.** Self-serve bookings, quote conversions, admin manual bookings, holds and
  repair blocks all write `reservations`. Serialized units: exclusion constraint on `blocked_period`
  (period widened by the category's turnaround buffer). Pooled items: locked count check.
- **Money is integer cents.** Prices are computed only in `lib/domain/pricing.ts`, on the server.
- **Paid state is written only by the Stripe webhook**, idempotent on `stripe_event_id`.
- **RLS on every table.** Server auth uses `supabase.auth.getClaims()`; never `getSession()` on the server.
  The Supabase secret key is used only in the webhook and admin server actions.
- **Restricted gear is quote-only** (Class 4 lasers, CO2/cryo, lifts, domes, stages, anything needing crew).
- **Business facts come from the owner.** Never invent phone numbers, addresses, prices, policies,
  certifications or testimonials. Missing facts render as `TODO(owner): ...` and block launch.
- **No owner PII or private pricing in git.** This repository is public.

## How work flows

- One spec per feature in `docs/specs/NNN-name.md` (Superpowers brainstorming writes it). Status line:
  `Status: draft | in-progress | done`.
- Superpowers drives the work: plan in small tasks, an isolated worktree (use Claude Code's built-in
  worktree tool; `git worktree add` is blocked by the sandbox here), tests first, review, finish the branch.
- Subagents: `test-engineer` writes failing tests first; `db-architect`, `stripe-payments`, `ui-builder`
  implement in their areas; `reviewer` must say `REVIEW: PASS` before a PR.
- Hooks guard you: protected paths, destructive commands, a secret scan before every commit, formatting
  after edits, and a type and test check before you may finish. If a hook blocks you, fix the cause; never
  work around it.
- Commits: run `git add` and `git commit` as separate commands, and commit with explicit paths
  (`git commit -m "..." -- <paths>`). Branch per task; PRs carry the `agent` label. Never push to `main`.
- At three open `agent` PRs, stop starting new features (the session start banner says so).
- Owner-only: merging, production deploys and migrations, live Stripe keys, DNS, deleting data.
