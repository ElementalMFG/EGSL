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

## How this project is developed

Claude Code does most of the implementation under the rules in `CLAUDE.md`, the guard hooks in
`.claude/hooks/` and the required CI checks. The owner reviews and merges every pull request. The plan,
decisions and scope are in `docs/PLAN.md`.
