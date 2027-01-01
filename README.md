# EG Sound & Lighting platform

Website and rental-booking system for EG Sound & Lighting. Built with Next.js 16, Supabase and Stripe.

## Getting started

```bash
npm ci
cp .env.example .env.local
npx supabase start          # local database (needs a container engine)
npx supabase status         # copy the local keys into .env.local
./scripts/setup-dev.sh      # checks everything is in place
npm run dev
```

## Checks

| Command            | What it checks                                                    |
| ------------------ | ----------------------------------------------------------------- |
| `npm run check`    | types, lint, formatting, unit + hook tests, production build      |
| `npm run test:db`  | pgTAP database tests, RLS on every table, migration rules         |
| `npm run test:e2e` | browser flows and WCAG 2.2 AA accessibility on a production build |

CI runs all of them, plus a secret scan of the full history, on every pull request.

`e2e/performance.spec.ts` measures speed, so it runs alone, after the other browser tests. To run only it:
`npm run test:e2e -- --project=speed --no-deps`. In a full run it is skipped when a test before it fails.

## Reference page

`/design` shows the style guide: colours, text styles, buttons, cards, motion and every other building block. The pages
below it show the frames, the endless movement and the error messages. They are "not found" unless the switch is on:

```bash
ENABLE_REFERENCE_PAGE=1 npm run dev     # then open http://localhost:3000/design
```

The switch is read when the site is built. Leave it unset on a public site.

## How this project is developed

Claude Code does most of the implementation; the owner approves every spec. Pull requests are merged once CI and review pass; production stays with the owner (constitution XI).

- **What to build:** `docs/rebuild/backlog.md` maps every requirement and feature of the legacy app to 56 features. `npm run check:backlog` proves nothing was dropped.
- **Rules:** `.specify/memory/constitution.md`.
- **Workflow:** [Spec Kit](https://github.com/github/spec-kit) writes each feature's spec, plan and tasks in `specs/NNN-name/`. [Superpowers](https://github.com/obra/superpowers) builds it test-first in an isolated worktree, with review.
- **Start or continue:** run `/rebuild-next` in Claude Code.
- **Guardrails:** hooks in `.claude/hooks/` and the required CI checks.
