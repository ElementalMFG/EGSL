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
2. `spec.md` has no `[NEEDS CLARIFICATION` markers.
3. The latest `/speckit-analyze` report for this feature has no CRITICAL findings (rerun it if
   `spec.md`, `plan.md` or `tasks.md` changed since).

## Step 1: compile the execution plan (no new scope)

Use superpowers:writing-plans in COMPILE MODE and write `FEATURE_DIR/execution-plan.md`:

- Header: Goal from spec.md; `**Spec:** FEATURE_DIR/spec.md` (and plan.md, data-model.md, contracts/);
  Global Constraints copied verbatim from `.specify/memory/constitution.md` and the Technical Context
  of plan.md; Review Focus from the spec's edge cases.
- One `### Task N: <name>` per reviewable unit. Group each test task with the implementation tasks it
  proves. Every task carries `**Covers:** T0xx, T0yy` and the Files / Interfaces / TDD steps blocks.
- Do not add, drop or change requirements. A gap is a finding: stop, fix it with `/speckit-tasks` or
  `/speckit-clarify`, and recompile.
- Run `node .specify/extensions/sp/scripts/speckit-coverage.mjs FEATURE_DIR`. Every T-ID in tasks.md must appear in exactly
  one `**Covers:**` line. Do not continue until it exits 0.
- Commit spec artifacts and the execution plan with explicit paths.

## Step 2: execute

Use superpowers:subagent-driven-development with PLAN_FILE = `FEATURE_DIR/execution-plan.md`
(it creates the native worktree through superpowers:using-git-worktrees, branch name = the feature
directory name, e.g. `003-catalog`). In the worktree, export
`SPECIFY_FEATURE_DIRECTORY=<worktree>/specs/<feature>` before running any Spec Kit script.
After each task passes review, mark its covered T-IDs `[X]` in tasks.md in the same commit.

## Step 3: converge and finish

1. Run `/speckit-converge`. If it appends tasks, recompile (Step 1, new tasks only) and execute them.
2. `npm run check` must pass, plus `npm run test:db` and `npm run test:e2e` when the feature touches
   the database or UI.
3. Use superpowers:finishing-a-development-branch (option: push and open a PR with the `agent` label;
   never merge).