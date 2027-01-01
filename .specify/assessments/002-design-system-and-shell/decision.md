# Decision: Design system and site shell

- **Slug**: 002-design-system-and-shell
- **Decided**: 2026-12-30
- **Verdict**: go
- **Artifacts reviewed**: intake.md | problem.md | concept.md (evidence: the real logo, business-facts.md, the legacy navigation, footer, error and sidebar components)

## Scorecard

| Criterion | Rating | Justification |
| --- | --- | --- |
| Problem validity | strong | The app is still the starter page; five features wait on this. |
| Evidence strength | adequate | The brand comes from the live site; the legacy code was read directly. No visitor research exists. |
| Value vs. inaction | strong | No public page can be built consistently without it. |
| Feasibility / appetite | strong | Option B is medium and uses the stack already chosen. |
| Strategic fit | strong | Constitution VIII, IX and X, and the accessibility and speed budgets. |
| Risk posture | adequate | Missing phone and vector logo have visible stand-ins; motion is held back to protect speed. |

## Verdict & Rationale

Go. Backlog rows are never killed (rebuild-next section 4), and the scorecard supports it anyway.

## If go — Handoff to `/speckit-specify`

- **Problem**: no shared look, navigation, contact path or error handling for any page.
- **Chosen approach**: Option B, brand tokens and one shell with restrained motion.
- **In scope / out of scope**: as concept.md.
- **Success metrics**: as problem.md.
- **Carried-forward open questions**: O1 phone (`TODO(owner)`), O3 logo artwork (existing wordmark meanwhile).
