# EG Sound & Lighting platform

Website and rental-booking system for EG Sound & Lighting, a regional audio, lighting, staging and
event-production company. It replaces the legacy app with full feature coverage, on a current stack.
CI is the only status: never write "COMPLETE" or status documents.

The constitution is the highest rule. The plan is the background.

@.specify/memory/constitution.md
@AGENTS.md

## Where things are

| What                                             | Where                                                                                                         |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Scope: every feature to build, in order          | `docs/rebuild/backlog.md` (checked by `npm run check:backlog`)                                                |
| Legacy requirements (R-ids) and features (F-ids) | `docs/rebuild/requirements-register.md`, `docs/rebuild/legacy-app-inventory.md`                               |
| Approved master plan and build order             | `docs/rebuild/master-plan.md`                                                                                 |
| Look, system design, how it is run               | `docs/rebuild/design-guide.md`, `architecture.md`, `operating-model.md`, `core-flows.md`, `operations-map.md` |
| Old app, page by page, with every old criterion  | `docs/rebuild/legacy-review/`                                                                                 |
| Background, decisions, owner inputs              | `docs/PLAN.md`, `docs/decisions/`                                                                             |
| Feature specs, plans, tasks                      | `specs/NNN-name/` (Spec Kit)                                                                                  |
| Legacy app (read-only reference)                 | `/home/dylan/projects/EG Sound and Lighting/` (`apps/web`, `docs/stories`, `docs/prd`)                        |

The legacy app is **the model** for pages, functions, flows, look and motion: match it, then improve it. Its code
is mostly broken or mock, its copy is mostly invented, and its `*-COMPLETE.md` files are false, so rebuild the
code and never carry over invented facts. Never open
`.env*` or `.history/` there: they hold old credentials (deny rules block them).

## Stack

- **Runtime and language:** Node 26 (mise), TypeScript 6.0 pinned below 6.1.
- **App:** Next.js 16 App Router with Turbopack, React 19, Tailwind 4 and shadcn/ui on Base UI, nuqs
  for URL state, Zod 4.
- **Services:** Supabase (local stack, Docker), Stripe Checkout, Resend with react-email.
- **Tests:** Vitest 5, Playwright with axe, fast-check, pgTAP.

Next 16 specifics:

- `proxy.ts` replaces `middleware.ts` and runs on the Node runtime only.
- `params`, `searchParams`, `cookies()` and `headers()` are async.
- `next lint` is gone; use `npm run lint`.

There is no TanStack Query or Zustand. Server Components read the data and Server Actions write it.

## Commands

| Task                                    | Command                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------ |
| Dev server                              | `npm run dev`                                                            |
| Local database                          | `npx supabase start` / `stop`; `npx supabase db reset`                   |
| All checks (CI minus DB and E2E)        | `npm run check`                                                          |
| Database tests + lint + migration rules | `npm run test:db`                                                        |
| E2E + accessibility                     | `npm run test:e2e` (first run: `npm run e2e:install`)                    |
| New migration / DB types                | `npx supabase migration new <name>` / `npm run db:types`                 |
| Spec Kit CLI (pinned)                   | `uvx --from git+https://github.com/github/spec-kit.git@v1.5.1 specify …` |

## How work flows: Spec Kit decides WHAT, Superpowers does HOW

To start or continue the rebuild, run `/rebuild-next`. It picks the next backlog feature and walks it
through the steps below.

1. **Discover:** `/speckit-assess-*` against the legacy references listed in that backlog row.
2. **Specify, then clarify:** `/speckit-specify` with the backlog row, its R-ids and F-ids, then
   `/speckit-clarify`. Missing business facts become `TODO(owner)`, never guesses.
3. **Owner approves the spec.** Stop and ask; do not plan an unapproved spec.
4. **Plan and tasks:** `/speckit-plan`, then `/speckit-tasks`. `/speckit-analyze` runs automatically
   and must report no CRITICAL findings.
5. **Execute:** `/speckit-sp-execute` compiles `tasks.md` into `execution-plan.md` (checked by the
   coverage script), then runs Superpowers subagent-driven development: native worktree, test-first,
   task review.
6. **Finish:** `/speckit-converge`, then the checks, then `reviewer` (`REVIEW: PASS`), then a PR with
   the `agent` label. Merge it under constitution XI once CI and the review pass.

Switched off, because they overlap:

- Superpowers `brainstorming` and planning (they must not write `docs/superpowers/`).
- `/speckit-implement` (blocked by a hook).
- `/speckit-bug-fix`.

Bugs go `/speckit-bug-assess`, then Superpowers systematic debugging with TDD, then `/speckit-bug-test`.
Small changes that alter no acceptance criterion skip Spec Kit: copy, typos, dependency bumps.

## Rules for you

- **Subagents:** `test-engineer` writes failing tests first. `db-architect`, `stripe-payments` and
  `ui-builder` implement in their areas. `reviewer` reviews read-only.
- **Hooks guard you:** protected paths, destructive commands, a secret scan on commit, formatting, and
  a type and test check before you finish. If one blocks you, fix the cause; never work around it.
- **Worktrees:** use Claude Code's built-in worktree tool. `git worktree add` is blocked here.
- **Commits:** `git add` and `git commit` as separate commands, with explicit paths
  (`git commit -m "…" -- <paths>`). Never push to `main`.
- **Backpressure:** at three open `agent` PRs, stop starting features.
- **Merging (constitution XI):** merge your own PRs, and Dependabot patch and minor updates, once the 4
  required checks pass and `reviewer` finds nothing blocking. Squash, and pin the commit that passed:
  `gh pr merge <N> --squash --match-head-commit <sha>`. For a Dependabot major version, tell the owner
  what changes first.
- **Owner-only:** approving specs and constitution amendments, production deploys and migrations, live Stripe keys, DNS, deleting
  data or repositories, paid services, and changes to `.claude/settings.json`, `.claude/hooks/` or CI.
  The owner unlocks those files for one task with `.claude/ALLOW_CONFIG_EDITS`.

## Owner preferences (standing decisions)

- **Free and first-party first.** Prefer free, native or first-party tools when they are equal or
  better. State any cost before proposing a paid service. Hosting cost (O13) is open: raise it before
  018, with the free options and their costs.
- **Keep it simple.** Do the work end to end, and ask only for decisions that are really the owner's.
  Continue `/rebuild-next` from feature to feature, and stop at each new spec's approval.
- **Supabase is local only.** The cloud project is closed. Old Supabase and Stripe keys in the legacy
  history are known and closed: never raise, test or list them.
- **Facts come from the owner or the live site** (`docs/rebuild/business-facts.md`). Keep `TODO(owner)`
  for phone, email, address, hours, timezone, admin emails and policies. When a feature needs them,
  collect them into one list and ask once.
- **Look.** The old app's neon colours, layout and motion (`docs/rebuild/design-guide.md`), with a subtle 3D sparkle
  on the home page and no stage or beams. A design idea that is in neither the old app nor an approved spec is a
  question for the owner first.
- **Essentials first.** Only stages A to D are specified and built before launch; everything else waits
  (`docs/rebuild/master-plan.md` section 4).
- **Simple and self-run.** Build every feature the simplest reliable way, so one person can run the business from
  admin without a developer (`docs/rebuild/operating-model.md`).
- **Prices.** Prices may be public, and sheet prices are per day.
- **Inventory.** Never create `data/inventory/approved.csv` before the owner approves the list.
- **GitHub.** Use plain `gh`. Never delete a repository unless the owner asks for it.
