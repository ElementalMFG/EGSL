// PostToolUse (Write|Edit|MultiEdit): format the file, then show remaining lint errors to Claude.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { absFile, mainDir, projectDir, readInput, relPath, run } from './lib.mjs'

const input = readInput()
const file = absFile(input, input.tool_input?.file_path)
const root = projectDir(input, file)
const rel = relPath(root, file)
if (!rel || rel.startsWith('node_modules/') || !existsSync(path.join(root, rel))) process.exit(0)

const binDir = existsSync(path.join(root, 'node_modules')) ? root : mainDir(input)
const bin = (name) => path.join(binDir, 'node_modules', '.bin', name)

if (/\.(tsx?|jsx?|mjs|cjs|css|json|md|mdx|ya?ml)$/.test(rel) && existsSync(bin('prettier'))) {
  run(bin('prettier'), ['--write', '--log-level', 'warn', rel], root, 60_000)
}

if (/\.(tsx?|jsx?|mjs|cjs)$/.test(rel) && existsSync(bin('eslint'))) {
  const lint = run(bin('eslint'), ['--fix', '--no-warn-ignored', rel], root, 120_000)
  if (lint.code !== 0) {
    process.stderr.write(`ESLint errors remain in ${rel}:\n${lint.out.slice(-3000)}\n`)
    process.exit(2) // PostToolUse: the edit stays; Claude sees the errors and fixes them
  }
}

process.exit(0)
