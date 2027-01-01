---
name: rebuild-next
description: Continue the legacy-to-new rebuild. Finds the next feature in docs/rebuild/backlog.md that is not yet merged, checks its dependencies and owner inputs, and walks it through Spec Kit (assess, specify, clarify) to owner approval, or resumes it at the right step. Use when asked to start, continue or advance the rebuild, or "what's next".
---

# Rebuild: next feature

The backlog (`docs/rebuild/backlog.md`) is the scope and order. The constitution governs everything.
This skill never skips the owner's approval of a spec, and merges only as constitution XI allows.

## 0. Preflight

- `gh auth status` must succeed (the PR queue and states come from GitHub). If it fails, stop and give
  the owner the exact sign-in command. Use plain `gh …`, including admin calls: EG sessions get the full ElementalMFG login as `GH_TOKEN`.
- Run `scripts/setup-dev.sh`. Start the local stack with `npx supabase start` before execute (fixed on the
  workstation 2026-12-29). If it can't start, the CI database job is the fallback gate (see
  `/speckit-sp-execute` Step 3); say so in the report.
- `git status` must be clean and `main` up to date with `origin/main` before starting a new feature.

## 1. Find where we are

1. Up to launch, take the features in the order of `docs/rebuild/core-flows.md` section 4; after
   launch, in the backlog's stage tables, E to H. Read each feature's section. Ignore "Left out or replaced".
   Features listed there as "built together" are one spec, one branch and one PR. Read
   `docs/rebuild/operating-model.md`: every spec names the simplest complete version.
2. For each row `NNN-name`, work out its state:
   - **merged:** a commit on `main` with tasks.md fully `[X]` (`git log main -- specs/NNN-*`), or a
     merged PR (`gh pr list --state merged --search NNN-`).
   - **in PR:** an open PR (`gh pr list --label agent`).
   - **in progress:** `specs/NNN-name/` exists. Find the first missing artifact: spec.md, then the
     spec's `**Status**: Approved`, then plan.md, tasks.md, execution-plan.md, then unticked T-IDs.
   - **not started:** none of the above.
3. Finish open `agent` PRs first (section 3, "in PR"). The next feature is the first row that is not merged and not in PR, and whose **Deps** are all
   merged. If a dependency is only in PR, say so and pick the next independent row instead.
4. If three `agent` PRs are open, stop. Tell the owner the review queue is full and list the PRs.

## 2. Check owner inputs before writing anything

Read the backlog section "Owner decisions needed", and `docs/PLAN.md` section 10.

- If a decision **blocks** this feature and is still unanswered, ask the owner now, in one message,
  with concrete options.
- If the owner is not available, continue only where the gap can be a visible `TODO(owner)`, not a
  guess. Pricing rules and policies can't be guessed; copy can be placeholdered.

## 3. Resume at the right step

| State             | Do                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| not started       | `git switch -c NNN-name main` (the backlog name, e.g. `001-data-foundation`); then `/speckit-assess-intake` using the row's Legacy reference paths (read-only; skip `*-COMPLETE.md`, never open `.env*` or `.history/`). Then `-define`, `-shape`, `-decide`. Then do the legacy comparison (section 3a). Then, with `SPECIFY_FEATURE_DIRECTORY=specs/NNN-name` exported (this fixes the number and name; Spec Kit uses it as-is), `/speckit-specify "<row text>; covers <R-ids>; replaces <F-ids>; legacy: <paths>"`. Then `/speckit-clarify`. |
| resuming any step | `git switch NNN-name` and export `SPECIFY_FEATURE_DIRECTORY=specs/NNN-name` first.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| spec not approved | Summarise the spec for the owner: user stories, acceptance criteria, R-ids covered, TODO(owner) list. Ask for approval. **Stop here until they approve.**                                                                                                                                                                                                                                                                                                                                                                                       |
| approved, no plan | `/speckit-plan`, then `/speckit-tasks` (analyze runs automatically; fix CRITICAL findings).                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| tasks ready       | `/speckit-sp-execute`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| tasks done, no PR | `/speckit-converge`, then the checks, then `reviewer`, then finish the branch as a PR labelled `agent` and merge it under constitution XI.                                                                                                                                                                                                                                                                                                                                                                                                      |
| in PR             | Wait for the 4 required checks. Run `reviewer` on the head commit if it has not passed that commit. Then merge it under constitution XI, update `main`, and go back to step 1.                                                                                                                                                                                                                                                                                                                                                                  |

## 3a. Legacy comparison (before every spec that has screens or flows)

The new version must match or beat the old one, so look at the old one, not only at its requirements.

1. Read the row's legacy pages and components in full.
2. Run the old app from a scratch copy: `git archive HEAD apps/web` from the legacy repo, without
   `.env*` or `.history`, with dummy settings and a local port. Never run it inside the legacy repo.
   Capture every screen the row replaces, on desktop and phone, and walk through its flows.
3. Write `specs/NNN-name/legacy-parity.md`: what to keep and do better, faults not to repeat, what
   belongs to a later feature, and what is not carried over and why. Never commit the old screenshots
   or its invented copy.
4. Each "keep" and "fault" row points to a requirement in the spec. Before the PR, compare the new
   screens side by side with the old ones.

## 3b. Independent spec review (before asking for approval)

Give the finished spec to the `reviewer` agent with its R-ids, the legacy paths, the data it relies on and
the neighbouring backlog rows. Ask for wrong, contradictory or untestable requirements, coverage gaps,
missing failure and accessibility cases, and conflicts with earlier features. Settle every finding in the
spec, then ask the owner.

## 4. Coverage stays honest

- A backlog row is never killed by the assess pipeline. If `/speckit-assess-decide` returns anything
  other than go, turn its reasons into owner questions and `TODO(owner)` items in the spec, and continue.
- The spec lists every R-id in its backlog row, under its requirements.
- If clarification shows an R-id doesn't belong here, or should be parked, open a backlog change in
  the same PR and say so in the PR body. Never drop it silently.
- `npm run check:backlog` must stay green.

## 5. Report

End with:

- the feature and step you reached
- what the owner needs to do: approve a spec or answer TODOs
- the next feature `/rebuild-next` will pick
