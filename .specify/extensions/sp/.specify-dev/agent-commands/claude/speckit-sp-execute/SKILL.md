---
name: speckit-sp-execute
description: Compile tasks.md into a Superpowers execution plan and run it with subagent-driven-development
compatibility: Requires spec-kit project structure with .specify/ directory
metadata:
  author: eg-platform
  source: sp:commands/speckit.sp.execute.md
  version: 0.1.0
user-invocable: true
disable-model-invocation: false
---

## User Input

```text
$ARGUMENTS
```

## Preconditions (each one is a check; stop and report if it fails)

1. Run `.specify/scripts/bash/check-prerequisites.sh --json --require-tasks --include-tasks` and parse
   FEATURE_DIR. `spec.md`, `plan.md` and `tasks.md` must exist.
2. `spec.md` has no `[NEEDS CLARIFICATION` markers and its `**Status**` is `Approved`.
3. The latest `/speckit-analyze` report for this feature has no CRITICAL findings (rerun it if
   `spec.md`, `plan.md` or `tasks.md` changed since).
4. The current branch is the feature branch (named like the feature directory, e.g. `001-data-foundation`),
   never `main`.

## Step 1: compile the execution plan (no new scope)

Use superpowers:writing-plans in COMPILE MODE and write `FEATURE_DIR/execution-plan.md` (never
`docs/superpowers/`):

- Header: Goal from spec.md; `**Spec:** FEATURE_DIR/spec.md` (and plan.md, data-model.md, contracts/);
  Global Constraints copied verbatim from `.specify/memory/constitution.md` and the Technical Context
  of plan.md; Review Focus from the spec's edge cases.
- One `### Task N: <name>` per reviewable unit. Group each test task with the implementation tasks it
  proves. Every task carries `**Covers:** T0xx, T0yy`, an `**Agent:**` line, and the Files / Interfaces /
  TDD steps blocks. Agent: `test-engineer` writes the failing tests first; then `db-architect`
  (migrations, SQL functions, RLS, pgTAP), `ui-builder` (components, pages) or `stripe-payments`
  (Stripe code), or `general-purpose` for anything else.
- Do not add, drop or change requirements. A gap is a finding: stop, fix it with `/speckit-tasks` or
  `/speckit-clarify`, and recompile.
- Run `npm run check:coverage -- FEATURE_DIR`. Every T-ID in tasks.md must appear in exactly one
  `**Covers:**` line. Do not continue until it exits 0.
- Commit spec artifacts and the execution plan on the feature branch, with explicit paths.

## Step 2: execute

Use superpowers:subagent-driven-development with PLAN_FILE = `FEATURE_DIR/execution-plan.md`. Dispatch
each task to the subagent named in its `**Agent:**` line. Work on the feature branch: if the checkout
is clean, work in place; otherwise create a native worktree from the feature branch (through
superpowers:using-git-worktrees) and export `SPECIFY_FEATURE_DIRECTORY=<worktree>/specs/<feature>`
before running any Spec Kit script. After each task passes review, mark its covered T-IDs `[X]` in
tasks.md in the same commit.

## Step 3: converge and finish

1. Run `/speckit-converge`. If it appends tasks, recompile (Step 1, new tasks only) and execute them.
2. `npm run check` must pass, plus `npm run test:e2e` when the feature touches the UI.
3. Database: run `npm run test:db` when the feature touches the database. If `scripts/setup-dev.sh`
   reports that containers cannot fork (the workstation pids limit), the local stack can't start:
   push the branch and use the CI job "Migrations, RLS and pgTAP (clean local stack)" as the database
   gate, and say so in the PR body.
4. Use superpowers:finishing-a-development-branch (option: push and open a PR with the `agent` label;
   do not merge here: `/rebuild-next` merges under constitution XI).
