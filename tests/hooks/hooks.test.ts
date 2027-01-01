// Feeds sample hook input to each .claude/hooks script, the way Claude Code does (JSON on stdin).
// A hook that silently passes everything would fail these tests.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const HOOKS = path.resolve(__dirname, '../../.claude/hooks')

function runHook(name: string, input: object, cwd: string = path.resolve(__dirname, '../..')) {
  const r = spawnSync(process.execPath, [path.join(HOOKS, name)], {
    input: JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: cwd },
  })
  return { code: r.status, stderr: r.stderr }
}

const bash = (command: string) => runHook('guard-bash.mjs', { tool_name: 'Bash', tool_input: { command } })

describe('every hook named in settings.json exists', () => {
  it.each([
    'guard-paths.mjs',
    'guard-bash.mjs',
    'format.mjs',
    'verify.mjs',
    'context.mjs',
    'agent-scope.mjs',
  ])('%s', (name) => expect(existsSync(path.join(HOOKS, name))).toBe(true))
})

describe('guard-bash', () => {
  it.each([
    'git push --force origin feature',
    'git push origin feature -f',
    'git push origin +feature',
    'git push origin main',
    'git push origin HEAD:main',
    'git -C /tmp/x push origin main',
    'npx supabase db push --linked',
    'npx supabase db reset --db-url postgres://x',
    'git reset --hard HEAD~1',
    'git clean -fdx',
    'git add . && git commit -m wip',
    // Built at runtime so secret scanners don't flag this fake key.
    `curl -d key=${'sk_' + 'live_'}abc123 https://api.stripe.com`,
  ])('blocks: %s', (command) => {
    expect(bash(command).code).toBe(2)
  })

  it.each([
    'git push -u origin feature/main-page',
    'git push origin feature --follow-tags',
    'npx supabase db reset',
    'npx supabase start',
    'git status && npm test',
    'echo store_abcdefghijklmnopqrstuvwxyz',
  ])('allows: %s', (command) => {
    expect(bash(command).code).toBe(0)
  })
})

describe('guard-paths', () => {
  const write = (file: string, cwd?: string) =>
    runHook('guard-paths.mjs', { tool_name: 'Write', tool_input: { file_path: file } }, cwd)

  it('blocks .env files but not .env.example', () => {
    expect(write('.env.local').code).toBe(2)
    expect(write('.env').code).toBe(2)
    expect(write('.env.example').code).toBe(0)
  })

  it('blocks agent config unless the owner unlocked it', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'guard-'))
    expect(write('.claude/settings.json', dir).code).toBe(2)
    expect(write('.claude/hooks/x.mjs', dir).code).toBe(2)
    expect(write('.github/workflows/ci.yml', dir).code).toBe(2)
    mkdirSync(path.join(dir, '.claude'), { recursive: true })
    writeFileSync(path.join(dir, '.claude/ALLOW_CONFIG_EDITS'), '')
    expect(write('.claude/settings.json', dir).code).toBe(0)
  })

  it('allows ordinary source files and paths outside the project', () => {
    expect(write('app/page.tsx').code).toBe(0)
    expect(write('/etc/hosts').code).toBe(0)
  })

  it('protects the same paths inside a native worktree', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'guard-wt-'))
    expect(write('.claude/worktrees/001-x/.claude/settings.json', dir).code).toBe(2)
    expect(write('.claude/worktrees/001-x/.github/workflows/ci.yml', dir).code).toBe(2)
    expect(write('.claude/worktrees/001-x/.env.local', dir).code).toBe(2)
    expect(write('.claude/worktrees/001-x/app/page.tsx', dir).code).toBe(0)
  })
})

describe('agent-scope', () => {
  const scoped = (file: string) =>
    spawnSync(process.execPath, [path.join(HOOKS, 'agent-scope.mjs'), 'supabase/', 'types/'], {
      input: JSON.stringify({ tool_input: { file_path: file } }),
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: path.resolve(__dirname, '../..') },
    }).status

  it('allows writes inside the scope and blocks the rest', () => {
    expect(scoped('supabase/migrations/1_x.sql')).toBe(0)
    expect(scoped('types/database.ts')).toBe(0)
    expect(scoped('app/page.tsx')).toBe(2)
  })

  it('applies the scope relative to a native worktree', () => {
    expect(scoped('.claude/worktrees/001-x/supabase/migrations/1_x.sql')).toBe(0)
    expect(scoped('.claude/worktrees/001-x/app/page.tsx')).toBe(2)
  })
})

describe('context (SessionStart)', () => {
  it('lists unfinished Spec Kit features with status and task counts', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ctx-'))
    mkdirSync(path.join(dir, 'specs/003-catalog'), { recursive: true })
    writeFileSync(path.join(dir, 'specs/003-catalog/spec.md'), '**Status**: Approved\n')
    writeFileSync(path.join(dir, 'specs/003-catalog/tasks.md'), '- [X] T001 a\n- [ ] T002 b\n')
    const r = spawnSync(process.execPath, [path.join(HOOKS, 'context.mjs')], {
      input: '{}',
      encoding: 'utf8',
      // An empty PATH: without `gh` the hook does not ask GitHub, which takes seconds and needs a network.
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir, PATH: '' },
    })
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('003-catalog (Approved, 1/2 tasks)')
    expect(r.stdout).toContain('/rebuild-next')
  })
})

describe('verify (Stop)', () => {
  it('lets Claude stop when already continuing because of this hook', () => {
    expect(runHook('verify.mjs', { stop_hook_active: true }).code).toBe(0)
  })
})
