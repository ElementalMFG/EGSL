// Shared helpers for this project's Claude Code hooks.
// Hooks run outside the sandbox: keep them self-contained (no imports from app code).
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'

export function readInput() {
  try {
    return JSON.parse(readFileSync(0, 'utf8') || '{}')
  } catch {
    return {}
  }
}

// The main checkout (where node_modules and the hook config live).
export function mainDir(input) {
  return process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd()
}

// The checkout a tool call acts on: a native worktree under .claude/worktrees/<name>/ when the
// file (or, without a file, the session cwd) is inside one; otherwise the main checkout.
export function projectDir(input, file) {
  const base = mainDir(input)
  const probe = file ? path.resolve(input.cwd || base, file) : path.resolve(input.cwd || base)
  const wtRoot = path.join(base, '.claude', 'worktrees') + path.sep
  if (probe.startsWith(wtRoot)) {
    const name = probe.slice(wtRoot.length).split(path.sep)[0]
    if (name) return path.join(wtRoot, name)
  }
  return base
}

// Absolute path of a tool's file argument (Claude Code sends absolute paths; tests may not).
export function absFile(input, file) {
  return file ? path.resolve(input.cwd || mainDir(input), file) : file
}

// Path of `file` relative to the project, with forward slashes; null if outside it.
export function relPath(root, file) {
  if (!file) return null
  const rel = path.relative(root, path.resolve(root, file))
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null
  return rel.split(path.sep).join('/')
}

export function run(cmd, args, cwd, timeoutMs = 240_000) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: timeoutMs })
  return { code: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, error: r.error }
}

// Exit 2 blocks the tool call (PreToolUse) or keeps Claude working (Stop); stderr goes to Claude.
export function block(message) {
  process.stderr.write(`${message}\n`)
  process.exit(2)
}
