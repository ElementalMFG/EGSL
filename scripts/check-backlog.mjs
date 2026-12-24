#!/usr/bin/env node
// Constitution IX: every legacy requirement (R-ids) and legacy feature (F-ids) must appear in
// docs/rebuild/backlog.md, either in a feature row or in the Parked table. Ranges like R-011–R-017 count.
// Exits 1 listing anything unmapped.
import { readFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(process.argv[2] ?? '.')
const read = (f) => readFileSync(path.join(root, 'docs/rebuild', f), 'utf8')

function ids(text, prefix) {
  const found = new Set()
  const re = new RegExp(String.raw`\b${prefix}-(\d{2,3})(?:\s*[–-]\s*(?:${prefix}-)?(\d{2,3}))?\b`, 'g')
  for (const m of text.matchAll(re)) {
    const a = Number(m[1])
    const b = m[2] ? Number(m[2]) : a
    for (let n = a; n <= b; n++) found.add(n)
  }
  return found
}

// The register defines R-ids in its table's first column; the inventory defines F-ids as "**F-NN ".
const register = read('requirements-register.md')
const defined = {
  R: new Set([...register.matchAll(/^\|\s*R-(\d{3})\s*\|/gm)].map((m) => Number(m[1]))),
  F: new Set([...read('legacy-app-inventory.md').matchAll(/\*\*F-(\d{2,3}) /g)].map((m) => Number(m[1]))),
}
const backlog = read('backlog.md')
const problems = []
for (const prefix of ['R', 'F']) {
  const mapped = ids(backlog, prefix)
  const missing = [...defined[prefix]].filter((n) => !mapped.has(n)).sort((a, b) => a - b)
  const width = prefix === 'R' ? 3 : 2
  if (missing.length) {
    problems.push(
      `${prefix}-ids not in backlog: ${missing.map((n) => `${prefix}-${String(n).padStart(width, '0')}`).join(', ')}`,
    )
  }
  console.log(
    `check-backlog: ${defined[prefix].size} ${prefix}-ids defined, ${defined[prefix].size - missing.length} mapped`,
  )
}
if (defined.R.size === 0 || defined.F.size === 0) problems.push('no ids parsed: the source format changed')
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
