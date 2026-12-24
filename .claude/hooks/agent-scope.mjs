// PreToolUse inside a subagent: allow writes only under the path prefixes given as arguments.
//   node .claude/hooks/agent-scope.mjs supabase/ types/
import { absFile, block, projectDir, readInput, relPath } from './lib.mjs'

const allowed = process.argv.slice(2)
const input = readInput()
const file = absFile(input, input.tool_input?.file_path ?? input.tool_input?.notebook_path)
const root = projectDir(input, file)
const rel = relPath(root, file)

if (rel && allowed.length > 0 && !allowed.some((p) => rel === p || rel.startsWith(p))) {
  block(
    `Blocked: this agent may only write under ${allowed.join(', ')}. Hand ${rel} back to the main session.`,
  )
}

process.exit(0)
