// SessionStart: plain stdout is added to Claude's context.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { projectDir, readInput, run } from './lib.mjs'

const BACKPRESSURE_LIMIT = 3

const input = readInput()
const root = projectDir(input)
const lines = []

const git = run('git', ['branch', '--show-current'], root, 10_000)
const branch = git.code === 0 ? git.out.trim() : ''
lines.push(`Branch: ${branch || '(detached)'}`)

// Spec Kit features: specs/NNN-name/{spec.md,tasks.md}. Show status and open task count for unfinished ones.
const specsDir = path.join(root, 'specs')
const readIf = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '')
const features = existsSync(specsDir)
  ? readdirSync(specsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && /^\d{3}-/.test(d.name))
      .map((d) => d.name)
      .sort()
  : []
const unfinished = []
for (const name of features) {
  const status = readIf(path.join(specsDir, name, 'spec.md'))
    .match(/^\*\*Status\*\*:\s*(.+)$/m)?.[1]
    ?.trim()
  const tasks = readIf(path.join(specsDir, name, 'tasks.md'))
  const open = (tasks.match(/^- \[ \] T\d+/gm) ?? []).length
  const done = (tasks.match(/^- \[[xX]\] T\d+/gm) ?? []).length
  if (!tasks || open > 0)
    unfinished.push(`${name} (${status ?? 'no spec'}${tasks ? `, ${done}/${open + done} tasks` : ''})`)
}
lines.push(`Features in progress: ${unfinished.length ? unfinished.join('; ') : 'none'}`)
lines.push('Rebuild: run /rebuild-next to continue (scope: docs/rebuild/backlog.md).')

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
