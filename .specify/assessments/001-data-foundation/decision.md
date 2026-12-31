# Decision: Data foundation

- **Slug**: 001-data-foundation
- **Decided**: 2026-12-24
- **Verdict**: go
- **Artifacts reviewed**: intake.md | problem.md | concept.md (evidence: legacy-app-inventory.md, requirements-register.md, the inventory sheet itself)

## Scorecard

| Criterion | Rating | Justification |
| --- | --- | --- |
| Problem validity | strong | Every later feature needs it; legacy data layer is demonstrably broken (inventory §2, §6). |
| Evidence strength | adequate | Direct inspection of the legacy schema, seed and spreadsheet (100 lines, 25 multi-item rows, 6 unpriced). |
| Value vs. inaction | strong | Without it 004–016 can't start. |
| Feasibility / appetite | strong | Option B is medium and uses standard Supabase/Postgres features. |
| Strategic fit | strong | Constitution II, IV, V, VII, VIII, IX; backlog row 001 is first. |
| Risk posture | adequate | Local DB unavailable: mitigated by the CI database job. Prices in a public repo: mitigated by a gitignored private seed. |

## Verdict & Rationale

Go. Backlog rows are never killed (rebuild-next §4); here the scorecard supports going anyway.

## If go — Handoff to `/speckit-specify`

- **Problem**: no trustworthy, protected data layer and no usable copy of the real inventory.
- **Chosen approach**: Option B, minimal core schema plus reviewed import.
- **In scope / out of scope**: as concept.md.
- **Success metrics**: as problem.md.
- **Carried-forward open questions**: O10 (default no), O4 (after the review CSV), O1/O9 (settings as `TODO(owner)`).
