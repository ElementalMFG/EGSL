---
name: rebuild-next
description: Continue the legacy-to-new rebuild. Finds the next feature in docs/rebuild/backlog.md that is not yet merged, checks its dependencies and owner inputs, and walks it through Spec Kit (assess, specify, clarify) to owner approval, or resumes it at the right step. Use when asked to start, continue or advance the rebuild, or "what's next".
---

# Rebuild: next feature

The backlog (`docs/rebuild/backlog.md`) is the scope and order. The constitution governs everything.
This skill never skips owner approval and never merges.

## 1. Find where we are

1. Read the backlog tables in order: Launch, then 1.1, then AI. Ignore Parked.
2. For each row `NNN-name`, work out its state:
   - **merged:** a commit on `main` with tasks.md fully `[X]` (`git log main -- specs/NNN-*`), or a
     merged PR (`gh pr list --state merged --search NNN-`).
   - **in PR:** an open PR (`gh pr list --label agent`).
   - **in progress:** `specs/NNN-name/` exists. Find the first missing artifact: spec.md, then the
     spec's `**Status**: Approved`, then plan.md, tasks.md, execution-plan.md, then unticked T-IDs.
   - **not started:** none of the above.
3. The next feature is the first row that is not merged and not in PR, and whose **Deps** are all
   merged. If a dependency is only in PR, say so and pick the next independent row instead.
4. If three `agent` PRs are open, stop. Tell the owner the review queue is full and list the PRs.

## 2. Check owner inputs before writing anything

Read the backlog section "Owner decisions needed", and `docs/PLAN.md` section 10.

- If a decision **blocks** this feature and is still unanswered, ask the owner now, in one message,
  with concrete options.
- If the owner is not available, continue only where the gap can be a visible `TODO(owner)`, not a
  guess. Pricing rules and policies can't be guessed; copy can be placeholdered.

## 3. Resume at the right step

| State             | Do                                                                                                                                                                                                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| not started       | `/speckit-assess-intake` using the row's Legacy reference paths (read-only; skip `*-COMPLETE.md`, never open `.env*` or `.history/`). Then `-define`, `-shape`, `-decide`. Then `/speckit-specify --number NNN "<row text>; covers <R-ids>; replaces <F-ids>; legacy: <paths>"`. Then `/speckit-clarify`. |
| spec not approved | Summarise the spec for the owner: user stories, acceptance criteria, R-ids covered, TODO(owner) list. Ask for approval. **Stop here until they approve.**                                                                                                                                                 |
| approved, no plan | `/speckit-plan`, then `/speckit-tasks` (analyze runs automatically; fix CRITICAL findings).                                                                                                                                                                                                               |
| tasks ready       | `/speckit-sp-execute`.                                                                                                                                                                                                                                                                                    |
| tasks done, no PR | `/speckit-converge`, then the checks, then `reviewer`, then finish the branch as a PR labelled `agent`.                                                                                                                                                                                                   |

## 4. Coverage stays honest

- The spec lists every R-id in its backlog row, under its requirements.
- If clarification shows an R-id doesn't belong here, or should be parked, open a backlog change in
  the same PR and say so in the PR body. Never drop it silently.
- `npm run check:backlog` must stay green.

## 5. Report

End with:

- the feature and step you reached
- what the owner needs to do: approve, answer TODOs, or review a PR
- the next feature `/rebuild-next` will pick
