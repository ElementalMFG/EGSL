// PreToolUse (Write|Edit|MultiEdit|NotebookEdit): block writes to protected project paths.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { absFile, block, projectDir, readInput, relPath, run } from './lib.mjs'

const input = readInput()
const file = absFile(input, input.tool_input?.file_path ?? input.tool_input?.notebook_path)
const root = projectDir(input, file)
const rel = relPath(root, file)
if (!rel) process.exit(0) // outside the project: not this hook's business

const base = path.posix.basename(rel)

if (/^\.env/.test(base) && base !== '.env.example') {
  block(`Blocked: ${rel} holds secrets. Edit .env.example instead and tell the owner which values to set.`)
}

// Config that controls the agent itself. The owner unlocks it for one task with:
//   touch .claude/ALLOW_CONFIG_EDITS   (and removes the file afterwards)
const isAgentConfig =
  rel === '.claude/settings.json' ||
  rel.startsWith('.claude/hooks/') ||
  rel.startsWith('.github/workflows/') ||
  rel === '.claude/ALLOW_CONFIG_EDITS'
if (isAgentConfig && !existsSync(path.join(root, '.claude/ALLOW_CONFIG_EDITS'))) {
  block(
    `Blocked: ${rel} controls the agent's own guards or CI. Ask the owner to run ` +
      '`touch .claude/ALLOW_CONFIG_EDITS` for this task, or propose the change in the PR description.',
  )
}

// A committed migration may already be applied somewhere: never rewrite it, add a new one.
if (/^supabase\/migrations\/.+\.sql$/.test(rel)) {
  const tracked = run('git', ['ls-files', '--error-unmatch', rel], root, 10_000)
  if (tracked.code === 0) {
    block(
      `Blocked: ${rel} is a committed migration. Create a new migration with \`npx supabase migration new <name>\`.`,
    )
  }
}

process.exit(0)
