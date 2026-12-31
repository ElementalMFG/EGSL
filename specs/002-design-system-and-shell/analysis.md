# Analysis: spec, plan and tasks (2026-12-30, extended 2026-12-31)

| ID  | Category | Severity | Location   | Finding                                                               | Outcome                         |
| --- | -------- | -------- | ---------- | --------------------------------------------------------------------- | ------------------------------- |
| E1  | Coverage | MEDIUM   | tasks T014 | FR-017 (starter page gone) had work but no named test                 | Added to T014                   |
| E2  | Coverage | MEDIUM   | tasks T013 | FR-020 (places for account and basket) had no named test              | Added to T013                   |
| E3  | Coverage | MEDIUM   | tasks T035 | The edge case "typefaces fail to load" had no task                    | Added to T035                   |
| F1  | Order    | LOW      | tasks T026 | US3's suites check finished work, so some may pass when first written | Accepted: T030 fixes what fails |

- Requirements: 22 functional and 9 success criteria. All have at least one task.
- Tasks: 38. None without a requirement, story or setup purpose.
- Constitution conflicts: 0. Critical findings: 0. High findings: 0.

| Requirement | Tasks                        | Requirement | Tasks              |
| ----------- | ---------------------------- | ----------- | ------------------ |
| FR-001      | T001, T014, T027, T031       | FR-012      | T006, T029         |
| FR-002      | T014, T018                   | FR-013      | T004, T026 to T028 |
| FR-003      | T012, T014, T015, T017       | FR-014      | T014, T028, T033   |
| FR-004      | T013, T020                   | FR-015      | T031, T032         |
| FR-005      | T011, T016, T021             | FR-016      | T033, T034         |
| FR-006      | T013, T019                   | FR-017      | T014, T020         |
| FR-007      | T004 to T007                 | FR-018      | T006, T023         |
| FR-008      | T006, T023                   | FR-019      | T004, T022, T024   |
| FR-009      | T008, T022 to T025           | FR-020      | T013, T018, T025   |
| FR-010      | T002, T003, T009, T010, T025 | FR-021      | T008, T023         |
| FR-011      | T006, T029                   | FR-022      | T036               |

| Criterion | Tasks | Criterion | Tasks | Criterion | Tasks |
| --------- | ----- | --------- | ----- | --------- | ----- |
| SC-001    | T026  | SC-004    | T028  | SC-007    | T029  |
| SC-002    | T014  | SC-005    | T035  | SC-008    | T004  |
| SC-003    | T015  | SC-006    | T027  | SC-009    | T036  |

## Correction of 2026-12-31 (decision 0005)

The tables above describe the state of 2026-12-30. FR-023 to FR-027 and SC-010 to SC-012 were added, and T039 to T059.
`/speckit-analyze` has not been run again on the corrected documents.

| Requirement | Tasks            | Requirement or criterion | Tasks            |
| ----------- | ---------------- | ------------------------ | ---------------- |
| FR-002, 003 | T045 to T047     | FR-023                   | T050, T051, T057 |
| FR-007, 008 | T039 to T043     | FR-024                   | T040, T052, T053 |
| FR-011, 012 | T039, T040, T054 | FR-025                   | T052, T053       |
| FR-017      | T042, T048, T049 | FR-026, SC-011           | T057, T059       |
| FR-018      | T040, T041, T043 | FR-027                   | T055, T056       |
| FR-019      | T044, T052, T053 | SC-010                   | T050, T057       |
| FR-006      | T045, T047       | SC-012                   | T048             |
