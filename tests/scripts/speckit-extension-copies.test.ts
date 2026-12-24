// The sp bridge extension exists in its source (tools/speckit/superpowers-handoff) and in the copies
// Spec Kit installs. They must not drift: compare everything after the frontmatter, minus the
// "## User Input" block that the installer adds or keeps.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = path.resolve(__dirname, '../..')
const body = (rel: string) => {
  const s = readFileSync(path.join(root, rel), 'utf8')
  const afterFrontmatter = s.replace(/^---\n[\s\S]*?\n---\n/, '')
  return afterFrontmatter.replace(/## User Input\s*```text\s*\$ARGUMENTS\s*```/, '').trim()
}

describe.each(['execute', 'guard'])('sp %s command', (name) => {
  it('matches its source in every installed copy', () => {
    const source = body(`tools/speckit/superpowers-handoff/commands/speckit.sp.${name}.md`)
    for (const copy of [
      `.specify/extensions/sp/commands/speckit.sp.${name}.md`,
      `.specify/extensions/sp/.specify-dev/agent-commands/claude/speckit-sp-${name}/SKILL.md`,
      `.claude/skills/speckit-sp-${name}/SKILL.md`,
    ]) {
      expect(body(copy), copy).toBe(source)
    }
  })
})
