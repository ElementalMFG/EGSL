// PreToolUse (Bash): block destructive git/database commands and literal secrets; scan commits.
import { block, projectDir, readInput, run } from './lib.mjs'

const input = readInput()
const root = projectDir(input)
const cmd = String(input.tool_input?.command ?? '')

const SECRET =
  /(sk_live_|rk_live_|whsec_|sbp_|github_pat_|ghp_|\bre_[A-Za-z0-9]{20,}|eyJhbGciOi[A-Za-z0-9_-]{20,}\.)/
if (SECRET.test(cmd)) {
  block(
    'Blocked: the command contains a secret-shaped value. Read secrets from .env.local or the environment, never inline.',
  )
}

// Split on shell separators so each git/supabase invocation is judged on its own.
const parts = cmd.split(/&&|\|\||;|\n|\|/).map((p) => p.trim())
// `git -C <dir> <verb>` and `VAR=x git <verb>` both count as `git <verb>`.
const GIT = String.raw`^(\S+=\S+\s+)*git(\s+-C\s+("[^"]*"|'[^']*'|\S+))*\s+`
const gitVerb = (part, verb) => new RegExp(GIT + verb + String.raw`\b`).test(part)

for (const part of parts) {
  if (gitVerb(part, 'push')) {
    if (
      /\s(--force|--force-with-lease|--force-if-includes|-f|--mirror|--delete|-d)(\s|=|$)|\s\+\S/.test(part)
    ) {
      block('Blocked: force, mirror or delete pushes are owner-only.')
    }
    if (/\s(\S*:)?(main|master)(\s|$)/.test(part)) {
      block('Blocked: never push to main. Push a feature branch and open a PR.')
    }
  }
  if (
    /\bsupabase\s+(db\s+(push|reset)|migration\s+repair)\b/.test(part) &&
    /--linked|--db-url|--project-ref/.test(part)
  ) {
    block('Blocked: commands against a remote database are owner-only. Use the local stack.')
  }
  if (gitVerb(part, String.raw`(clean\s+-\S*f\S*|reset\s+--hard|checkout\s+--\s+\.|restore\s+\.)`)) {
    block('Blocked: this discards work. Ask the owner first.')
  }
}

const commits = parts.some((p) => gitVerb(p, 'commit'))
if (commits) {
  if (parts.some((p) => gitVerb(p, 'add'))) {
    block('Run `git add` and `git commit` as separate commands, so the secret scan sees what is staged.')
  }
  const scan = run(
    'gitleaks',
    ['git', '--pre-commit', '--staged', '--redact', '--no-banner', '--exit-code', '1'],
    root,
  )
  if (scan.error) block('Blocked: gitleaks is not on PATH, so staged changes cannot be scanned for secrets.')
  if (scan.code !== 0)
    block(`Blocked: gitleaks found a secret in the staged changes.\n${scan.out.slice(-2000)}`)
}

process.exit(0)
