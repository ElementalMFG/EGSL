# 0002 Spec Kit for specification, Superpowers for execution; full legacy coverage

Date: 2026-12-23 · Status: accepted (owner direction) · Supersedes: D3 and D5 scope wording in ADR 0001

## Context

The owner directed four things:

- The rebuild must include all relevant pages, flows, features and content of the legacy app.
- The latest technology at every layer.
- A dev system that can carry out the whole rebuild.
- Spec Kit and Superpowers in place of the BMAD stories and epics.

ADR 0001 had chosen Superpowers only, and a reduced v1 scope.

## Decisions

1. **Spec Kit v1.5.1** owns the specification layer. It is pinned through a one-off `uvx`, so nothing
   is installed globally:
   - constitution, assess (brownfield), specify, clarify, plan, tasks, analyze, converge
   - bug-assess and bug-test

   **Superpowers v7.1.0** owns execution: native worktree, TDD, subagent-driven development, review,
   finishing the branch.

2. A local bridge extension `sp` (`tools/speckit/superpowers-handoff/`) does three things:
   - makes analyze mandatory after tasks
   - blocks `/speckit-implement`
   - compiles `tasks.md` into a Superpowers `execution-plan.md`

   `scripts/speckit-coverage.mjs` proves every task is covered exactly once.

   We rejected the three community bridges: they are discovery-only in the catalog, use the inline
   executor, or were tested against older versions.

3. **Scope is full coverage, traced.**
   - `docs/rebuild/backlog.md` maps all 250 legacy requirements and all 104 legacy features to 32
     features (Launch, 1.1, AI) or to a Parked row with a reason.
   - `scripts/check-backlog.mjs` enforces this in `npm run check`.
   - D5's "no sales cart" stands, as a Parked row: equipment sales go through quotes.
4. **Stack refresh** (`docs/rebuild/stack-research.md`):
   - Node 26 LTS and TypeScript 6.0 (held below 6.1 for typescript-eslint).
   - nuqs instead of TanStack Query and Zustand; Server Components and Server Actions for data.
   - react-email 6; Vercel AI SDK for the AI phase, replacing Genkit.
   - Sentry, BotID and firewall rate limits, nonce CSP, Vercel Analytics.
   - Booking engine as Postgres functions; Postgres full-text search; admin MFA.
5. Domain rules move from CLAUDE.md into `.specify/memory/constitution.md`, which is the single source.
   `/rebuild-next` is the entry point that walks the backlog.

## Consequences

- Every feature gets spec, plan and tasks artifacts plus an owner approval step before code.
- Scope changes are visible diffs to the backlog.
- Revisit Spec Kit if the bridge breaks on upgrade. Upgrade with
  `specify integration upgrade` / `extension update` and review the diff.
