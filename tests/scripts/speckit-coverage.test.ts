// The coverage checker is a gate (every Spec Kit task must reach a Superpowers task), so it is tested too.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const SCRIPT = path.resolve(__dirname, '../../scripts/speckit-coverage.mjs')

function check(tasks: string, plan: string) {
  const dir = mkdtempSync(path.join(tmpdir(), 'cov-'))
  writeFileSync(path.join(dir, 'tasks.md'), tasks)
  writeFileSync(path.join(dir, 'execution-plan.md'), plan)
  const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' })
  return { code: r.status, out: r.stdout + r.stderr }
}

const TASKS = '- [ ] T001 [P] [US1] test\n- [ ] T002 [US1] impl\n- [X] T003 docs\n'

describe('speckit-coverage', () => {
  it('passes when every task is covered exactly once', () => {
    const plan = '### Task 1: a\n**Covers:** T001, T002\n### Task 2: b\n**Covers:** T003\n'
    expect(check(TASKS, plan)).toMatchObject({ code: 0 })
  })

  it('fails when a task is not covered', () => {
    const r = check(TASKS, '### Task 1: a\n**Covers:** T001, T002\n')
    expect(r.code).toBe(1)
    expect(r.out).toContain('T003 is not covered')
  })

  it('fails when a task is covered twice', () => {
    const plan = '### Task 1: a\n**Covers:** T001, T002\n### Task 2: b\n**Covers:** T002, T003\n'
    expect(check(TASKS, plan).out).toContain('T002 is covered by more than one Task')
  })

  it('fails when the plan invents a task', () => {
    const plan = '### Task 1: a\n**Covers:** T001, T002, T003, T009\n'
    expect(check(TASKS, plan).out).toContain('T009 is covered by Task 1 but is not in tasks.md')
  })
})
