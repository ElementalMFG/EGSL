---
name: speckit-sp-guard
description: 'Stop speckit-implement: this project implements through /speckit-sp-execute'
compatibility: Requires spec-kit project structure with .specify/ directory
metadata:
  author: eg-platform
  source: sp:commands/speckit.sp.guard.md
  version: 0.1.0
user-invocable: true
disable-model-invocation: false
---

STOP. Do not run `/speckit-implement` in this project.

Implementation is owned by Superpowers. Tell the user: "This project implements through
`/speckit-sp-execute`, which runs the Superpowers worktree, TDD, subagent and review loop against
tasks.md." Then end the `/speckit-implement` run without editing any file.