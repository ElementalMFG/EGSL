// SessionStart: plain stdout is added to Claude's context.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { projectDir, readInput, run } from './lib.mjs'

const BACKPRESSURE_LIMIT = 3

const input = readInput()
const root = projectDir(input)
const lines = []

const branch = run('git', ['branch', '--show-current'], root, 10_000).out.trim()
lines.push(`Branch: ${branch || '(detached)'}`)

const specsDir = path.join(root, 'docs/specs')
if (existsSync(specsDir)) {
  const active = readdirSync(specsDir)
    .filter((f) => f.endsWith('.md'))
    .filter((f) => /^Status:\s*in-progress/im.test(readFileSync(path.join(specsDir, f), 'utf8')))
  lines.push(`Active specs: ${active.length ? active.join(', ') : 'none'}`)
}

const prs = run(
  'gh',
  ['pr', 'list', '--label', 'agent', '--state', 'open', '--json', 'number,title'],
  root,
  20_000,
)
if (prs.code === 0) {
  try {
    const list = JSON.parse(prs.out)
    lines.push(`Open agent PRs: ${list.length}${list.map((p) => `\n  #${p.number} ${p.title}`).join('')}`)
    if (list.length >= BACKPRESSURE_LIMIT) {
      lines.push(
        `BACKPRESSURE: ${list.length} agent PRs await review (limit ${BACKPRESSURE_LIMIT}). ` +
          'Do not start new feature work; help get open PRs mergeable, or stop and tell the owner.',
      )
    }
  } catch {
    // gh printed something other than JSON; skip the PR line
  }
}

process.stdout.write(`${lines.join('\n')}\n`)
