// Stop: Claude may not finish with type errors or failing related tests.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { block, mainDir, projectDir, readInput, run } from './lib.mjs'

const input = readInput()
// Loop guard: Claude is already continuing because of this hook. Let it stop, so an
// unfixable failure cannot loop forever; CI still blocks the merge.
if (input.stop_hook_active) process.exit(0)

const root = projectDir(input)
const changed = [
  ...run('git', ['diff', '--name-only', 'HEAD'], root, 10_000).out.split('\n'),
  ...run('git', ['ls-files', '--others', '--exclude-standard'], root, 10_000).out.split('\n'),
]
  .map((f) => f.trim())
  .filter((f) => /\.(tsx?|jsx?|mjs)$/.test(f) && existsSync(path.join(root, f)))

if (changed.length === 0) process.exit(0)

const binDir = existsSync(path.join(root, 'node_modules')) ? root : mainDir(input)
const bin = (name) => path.join(binDir, 'node_modules', '.bin', name)

// next typegen first: route types (LayoutProps, PageProps) are generated, as in `npm run typecheck`.
run(bin('next'), ['typegen'], root, 120_000)
const tsc = run(bin('tsc'), ['--noEmit', '--pretty', 'false'], root)
if (tsc.code !== 0) block(`Type check failed. Fix these before finishing:\n${tsc.out.slice(-4000)}`)

const tests = run(bin('vitest'), ['related', '--run', '--passWithNoTests', ...changed], root)
if (tests.code !== 0)
  block(`Tests related to your changes fail. Fix them before finishing:\n${tests.out.slice(-4000)}`)

process.exit(0)
