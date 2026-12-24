#!/usr/bin/env node
// Every Spec Kit task ID in tasks.md must be covered by exactly one Superpowers task in
// execution-plan.md (a "**Covers:** T001, T002" line under a "### Task N:" heading).
import { readFileSync } from 'node:fs'
import path from 'node:path'

const dir = process.argv[2]
if (!dir) {
  console.error('usage: speckit-coverage.mjs <feature-dir>')
  process.exit(2)
}
const tasks = readFileSync(path.join(dir, 'tasks.md'), 'utf8')
const plan = readFileSync(path.join(dir, 'execution-plan.md'), 'utf8')

const ids = [...tasks.matchAll(/^- \[[ xX]\] (T\d{3,})\b/gm)].map((m) => m[1])
const dupIds = ids.filter((id, i) => ids.indexOf(id) !== i)

const covered = new Map()
let current = null
for (const line of plan.split('\n')) {
  const h = line.match(/^#+\s+Task\s+([A-Za-z0-9]+)\b/)
  if (h) current = h[1]
  const c = line.match(/^\*\*Covers:\*\*\s*(.+)$/)
  if (c) {
    if (!current) throw new Error(`Covers line outside a Task heading: ${line}`)
    for (const id of c[1].match(/T\d{3,}/g) ?? []) {
      covered.set(id, [...(covered.get(id) ?? []), current])
    }
  }
}

const problems = []
for (const id of dupIds) problems.push(`${id} appears more than once in tasks.md`)
for (const id of ids) if (!covered.has(id)) problems.push(`${id} is not covered by any Task`)
for (const [id, owners] of covered) {
  if (!ids.includes(id)) problems.push(`${id} is covered by Task ${owners.join(', ')} but is not in tasks.md`)
  else if (owners.length > 1) problems.push(`${id} is covered by more than one Task: ${owners.join(', ')}`)
}
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(
  `OK: ${ids.length} Spec Kit tasks covered by ${new Set([...covered.values()].flat()).size} Superpowers tasks`,
)
