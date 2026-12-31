# Analysis: spec, plan and tasks (2026-12-31)

Made as `/speckit-analyze` describes, after the correction to the original look and its review. It replaces the
analysis of 2026-12-30. "Fixed" findings were found in this run and corrected in the same change.

## Findings

| ID  | Category      | Severity | Location                                 | Finding                                                                           | Outcome                                                                           |
| --- | ------------- | -------- | ---------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| E1  | Coverage      | HIGH     | data-model.md EquipmentType, HomeContent | Fields had no implementing task that names them                                   | Fixed: T044 and T049 name each field                                              |
| E2  | Coverage      | MEDIUM   | FR-007, FR-026; T031, T033               | Haze or plain black, and pictures, had no test on error pages and the admin frame | Fixed in T031 and T033                                                            |
| E3  | Coverage      | MEDIUM   | FR-024; T045                             | The logo's movement on hover had no test                                          | Fixed in T045                                                                     |
| F1  | Order         | LOW      | tasks.md Phases 5 to 9                   | Phase 9 runs before the open tasks of Phases 5 to 8, against the numbering        | Accepted: stated under Order and Dependencies                                     |
| F2  | Inconsistency | LOW      | execution-plan.md Tasks 2, 5, 6          | Finished tasks still describe the first look                                      | Accepted as history: the note at the top names the tasks that replace them        |
| A1  | Duplication   | LOW      | FR-018, FR-024; FR-012, FR-023           | Hover response and reduced motion are each stated twice                           | Accepted: the values are in contracts/design-tokens.md only                       |
| B1  | Ambiguity     | LOW      | FR-023                                   | "Slow" and "slight" have no number                                                | Accepted: the owner judges them in T059; speed, load and stopping are measured    |
| B2  | Placeholder   | LOW      | spec.md, Owner Inputs                    | O1, O3 and O12 are open                                                           | Accepted: shown as `TODO(owner)`, as constitution VIII asks; none blocks building |

## Requirement coverage

| Requirement | Has task? | Tasks                                            |
| ----------- | --------- | ------------------------------------------------ |
| FR-001      | yes       | T001, T014, T027, T031, T040                     |
| FR-002      | yes       | T014, T018, T045, T047                           |
| FR-003      | yes       | T012, T014, T015, T017, T045 to T047             |
| FR-004      | yes       | T013, T020, T045                                 |
| FR-005      | yes       | T011, T016, T021                                 |
| FR-006      | yes       | T013, T019, T045, T047                           |
| FR-007      | yes       | T005, T007, T031, T033, T039 to T043             |
| FR-008      | yes       | T039 to T041                                     |
| FR-009      | yes       | T008, T022, T024, T025, T053                     |
| FR-010      | yes       | T002, T003, T009, T010, T025                     |
| FR-011      | yes       | T029, T039, T050, T051, T054                     |
| FR-012      | yes       | T029, T040, T041, T050, T054                     |
| FR-013      | yes       | T026 to T028, T039, T048, T054                   |
| FR-014      | yes       | T014, T028, T033, T045                           |
| FR-015      | yes       | T031, T032                                       |
| FR-016      | yes       | T033, T034                                       |
| FR-017      | yes       | T014, T042, T048, T049                           |
| FR-018      | yes       | T040, T041, T043                                 |
| FR-019      | yes       | T044, T052, T053                                 |
| FR-020      | yes       | T013, T018, T025, T045, T047                     |
| FR-021      | yes       | T008, T023, T028                                 |
| FR-022      | yes       | T036                                             |
| FR-023      | yes       | T035, T050, T051, T057, T058                     |
| FR-024      | yes       | T040, T041, T043, T045, T047 to T049, T052, T053 |
| FR-025      | yes       | T050 to T053                                     |
| FR-026      | yes       | T031, T033, T057, T059                           |
| FR-027      | yes       | T055, T056                                       |

| Criterion | Has task? | Tasks            |
| --------- | --------- | ---------------- |
| SC-001    | yes       | T026, T054, T058 |
| SC-002    | yes       | T014, T045       |
| SC-003    | yes       | T015, T045       |
| SC-004    | yes       | T028, T045       |
| SC-005    | yes       | T035             |
| SC-006    | yes       | T027, T045       |
| SC-007    | yes       | T029, T040, T054 |
| SC-008    | yes       | T039, T048       |
| SC-009    | yes       | T036             |
| SC-010    | yes       | T035, T050, T057 |
| SC-011    | yes       | T057, T059       |
| SC-012    | yes       | T048             |

## Constrained fields

| Fields (data-model.md)                                                           | Implementing task | Consistent? |
| -------------------------------------------------------------------------------- | ----------------- | ----------- |
| `PublicSettings.name`, `.tagline`, `.phone`, `.email`, `.facebook`, `.instagram` | T016              | yes         |
| `NavEntry.label`, `.href`, `.description`, `.children`                           | T017              | yes         |
| `NavEntry.tone`                                                                  | T046              | yes         |
| `EquipmentType.type`, `.label`, `.accent`, `.tone`                               | T044              | yes         |
| `HomeContent.facts`, `.stats`, `.tiles`, `.services`                             | T049              | yes         |

## Constitution

No conflict found. Points checked: tests come before code in every group (III); no old claim is carried over
and a test looks for them (VIII); the old app is the model and its code is not copied (IX); no new package (X); no
workflow, hook or settings change (XI).

Tasks without a requirement of their own: T037 (documents) and T038 (quickstart). Both belong to the finish.

## Totals

| Measure                  | Count                                   |
| ------------------------ | --------------------------------------- |
| Requirements             | 39 (27 functional, 12 success criteria) |
| Requirements with a task | 39 (100%)                               |
| Tasks                    | 59 (25 done, 34 open)                   |
| Ambiguities              | 2                                       |
| Duplications             | 1                                       |
| CRITICAL                 | 0                                       |
| HIGH still open          | 0                                       |
| MEDIUM still open        | 0                                       |

**Next**: build Task 12. The owner's answer to the corrected spec and to T059 is still needed.
