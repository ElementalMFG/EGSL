# /speckit-analyze record: 001-data-foundation

- **Run 1 (2026-12-24):** 2 CRITICAL (D1: MFA missing from `is_admin()`; D2: test-first ordering), 9 HIGH, 7 MEDIUM, 4 LOW. All were remediated in tasks.md, data-model.md, contracts/, plan.md, research.md and quickstart.md.
- **Run 2 (2026-12-24):** every run-1 finding Resolved, except C6, which is Partially resolved (type generation may need `postgres-meta`: verified on the first CI push per T003). New: 1 CRITICAL (N1: the category seed had no test first) and 7 MEDIUM/LOW.
- **Remediation after run 2:** N1 is fixed by T040 (a failing pgTAP test before T023). N2 (research R10), N3 (hand-written fixture SQL plus a sync check), N4 (package rows are seeded as kits in 007; spec refined), N5 (migration order), N6 (separate `set_updated_by`), N7 (test tree) and N8 (T032 labelled a regression guard, proven to fail first) are all fixed.
- **Status:** 0 CRITICAL, 0 HIGH open. Coverage: 9/9 R-ids, 5/5 F-ids, 18/18 FR, 7/7 SC have tasks.
