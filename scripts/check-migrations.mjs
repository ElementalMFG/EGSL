#!/usr/bin/env node
// Static checks on SQL migrations that pgTAP cannot see (docs/PLAN.md section 2, spec section 8 adapted).
// Exits 1 with a list of problems; prints the file count it checked so a silent no-op is visible.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const dir = path.resolve('supabase/migrations')
let files = []
try {
  files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
} catch {
  // no migrations directory yet
}

const RULES = [
  [
    /\b(real|double precision|float[48]?|money)\b/i,
    'floating-point or money type: store money as bigint cents',
  ],
  [/\bdrop\s+constraint\b/i, 'drops a constraint: needs an ADR in docs/decisions explaining why'],
  [/\bdisable\s+row\s+level\s+security\b/i, 'disables RLS'],
  [/\bgrant\s+all\b.*\bto\s+(anon|public)\b/i, 'grants everything to anon/public'],
  [
    /\bsecurity\s+definer\b(?![\s\S]{0,400}\bset\s+search_path\b)/i,
    'SECURITY DEFINER without SET search_path',
  ],
]

const problems = []
for (const file of files) {
  const sql = readFileSync(path.join(dir, file), 'utf8').replace(/--.*$/gm, '')
  for (const [pattern, message] of RULES) {
    if (pattern.test(sql)) problems.push(`${file}: ${message}`)
  }
  if (!/^\d{14}_[a-z0-9_]+\.sql$/.test(file))
    problems.push(`${file}: name must be <14-digit timestamp>_<snake_case>.sql`)
}

console.log(`check-migrations: ${files.length} migration file(s) checked`)
if (problems.length) {
  console.error(problems.map((p) => `  ✗ ${p}`).join('\n'))
  process.exit(1)
}
