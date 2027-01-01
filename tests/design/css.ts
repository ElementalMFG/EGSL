import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from 'tailwindcss'

// Reading app/globals.css, as written and as Tailwind builds it.

export const ROOT = fileURLToPath(new URL('../../', import.meta.url))
export const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

export interface Declaration {
  /** Preludes of the enclosing blocks, outermost first. */
  path: string[]
  property: string
  value: string
}

/** Every declaration in a stylesheet, with the blocks it sits in. Handles nesting. */
export function declarations(css: string): Declaration[] {
  const found: Declaration[] = []
  const path: string[] = []
  let text = ''
  let quote = ''
  let depth = 0

  const flush = () => {
    const match = /^([\w-]+)\s*:\s*([\s\S]*)$/.exec(text.trim())
    if (match && path.length > 0) {
      found.push({ path: [...path], property: match[1]!, value: match[2]!.trim() })
    }
    text = ''
  }

  for (const char of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (quote) {
      if (char === quote) quote = ''
    } else if (char === '"' || char === "'") quote = char
    else if (char === '(') depth += 1
    else if (char === ')') depth -= 1
    else if (depth === 0 && char === '{') {
      path.push(text.trim().replace(/\s+/g, ' '))
      text = ''
      continue
    } else if (depth === 0 && char === '}') {
      flush()
      path.pop()
      continue
    } else if (depth === 0 && char === ';') {
      flush()
      continue
    }
    text += char
  }
  return found
}

/** token -> hex, from the table of contracts/design-tokens.md: what the site must show. */
export const CONTRACT = new Map<string, string>(
  read('specs/002-design-system-and-shell/contracts/design-tokens.md')
    .split('\n')
    .filter((line) => /^\|\s*`[\w-]+`[^|]*\|\s*`#/.test(line))
    .flatMap((line) => {
      const [names = [], values = []] = line
        .split('|')
        .slice(1, 3)
        .map((cell) => [...cell.matchAll(/`([^`]+)`/g)].map((match) => match[1]!))
      return names.map((name, i): [string, string] => [name, values[values.length === 1 ? 0 : i]!])
    }),
)

/** The three gradients, 135deg, from and to: docs/rebuild/design-guide.md section 2. */
export const GRADIENTS = {
  neon: ['neon-green', 'neon-cyan'],
  audio: ['neon-purple', 'neon-cyan'],
  lighting: ['neon-orange', 'neon-yellow'],
} as const

const require = createRequire(import.meta.url)

/** The stylesheet behind a CSS `@import`, as the Tailwind build would find it. */
function stylesheetPath(id: string, base: string): string {
  if (id.startsWith('.')) return resolve(base, id)
  const parts = id.split('/')
  const name = parts.slice(0, id.startsWith('@') ? 2 : 1).join('/')
  const subpath = ['.', ...parts.slice(name.split('/').length)].join('/')
  const folder = require.resolve
    .paths(name)!
    .map((modules) => join(modules, name))
    .find((candidate) => {
      try {
        readFileSync(join(candidate, 'package.json'))
        return true
      } catch {
        return false
      }
    })
  if (!folder) throw new Error(`cannot resolve the stylesheet ${id}`)
  const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as {
    style?: string
    exports?: Record<string, string | { style?: string }>
  }
  const entry = manifest.exports?.[subpath]
  const file = typeof entry === 'string' ? entry : (entry?.style ?? manifest.style)
  if (!file) throw new Error(`no stylesheet for ${id}`)
  return join(folder, file)
}

/** app/globals.css built by Tailwind for the given class names. */
export async function build(candidates: string[]): Promise<string> {
  const compiler = await compile(read('app/globals.css'), {
    base: join(ROOT, 'app'),
    loadStylesheet: async (id, base) => {
      const path = stylesheetPath(id, base)
      return { path, base: dirname(path), content: readFileSync(path, 'utf8') }
    },
  })
  return compiler.build(candidates)
}
