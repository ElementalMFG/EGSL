import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

import { ROOT } from './css'

// 002 T005, T039 (FR-007, US1 scenario 7, research R3): colours typed by hand are rejected.

const eslint = new ESLint({ cwd: ROOT })
const FOLDERS = ['app/x.tsx', 'components/x.tsx']

async function lint(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath: `${ROOT}${filePath}` })
  const messages = result?.messages ?? []
  expect(messages.filter((message) => message.fatal)).toEqual([])
  return messages.filter((message) => message.ruleId === 'no-restricted-syntax')
}

// The first run loads ESLint and its rules, which takes seconds on a busy machine.
beforeAll(() => lint('', FOLDERS[0]!), 60_000)

const string = (text: string) => `export const value = '${text}'\n`
const template = (text: string) => `export const value = (extra: string) => \`p-2 \${extra} ${text}\`\n`
const templateStart = (text: string) => `export const value = (extra: string) => \`${text} \${extra}\`\n`
const className = (text: string) => `export const X = () => <div className="${text}">x</div>\n`

const REFUSED = [
  '#fff',
  '#05060A',
  '#05060acc',
  'rgb(0 0 0)',
  'rgba(0, 0, 0, 0.5)',
  'hsl(220 50% 10%)',
  'oklch(0.7 0.1 250)',
  'bg-zinc-50',
  'text-white',
  'hover:text-white',
  'dark:bg-black',
  'bg-black/[.06]',
  'border-t-slate-200',
  'from-blue-500',
  'bg-[#123456]',
  'hover:text-[#ccc]',
  // Tailwind writes spaces in arbitrary values as underscores.
  'shadow-[0_1px_2px_rgb(0_0_0/0.5)]',
  'shadow-[0_0_10px_rgba(0,0,0,0.5)]',
  'bg-[linear-gradient(#fff_0%,#000_100%)]',
  'shadow-[0_0_8px_#fff_inset]',
]

const ALLOWED = [
  'bg-card text-brand',
  'hover:bg-primary/90 border-input ring-ring',
  'text-type-rigging text-neon-purple-text border-neon-green/30 from-neon-orange to-neon-yellow',
  'gradient-neon gradient-text card-glow [--edge:var(--neon-pink)]',
  'text-sm text-[0.875rem] border-[3px]',
  'Black and white photography',
  'We hire white dance floors and black drapes.',
  '#main-content',
]

describe.each(FOLDERS)('colour rule in %s', (file) => {
  it.each(REFUSED)('refuses %s in a string', async (text) => {
    expect(await lint(string(text), file)).not.toEqual([])
  })

  it.each(REFUSED)('refuses %s in a template string', async (text) => {
    expect(await lint(template(text), file)).not.toEqual([])
    expect(await lint(templateStart(text), file)).not.toEqual([])
  })

  it.each(REFUSED)('refuses %s in a className attribute', async (text) => {
    expect(await lint(className(`p-2 ${text}`), file)).not.toEqual([])
  })

  it.each(ALLOWED)('accepts %s', async (text) => {
    expect(await lint(string(text), file)).toEqual([])
    expect(await lint(template(text), file)).toEqual([])
    expect(await lint(className(text), file)).toEqual([])
  })

  it('accepts the words black and white in page text', async () => {
    const code = 'export const X = () => <p>Black drapes and white floors</p>\n'
    expect(await lint(code, file)).toEqual([])
  })
})

describe('colour rule', () => {
  it.each(['app/(site)/about/page.tsx', 'app/x.ts', 'components/ui/button.tsx'])(
    'covers %s',
    async (file) => {
      expect(await lint(string('bg-zinc-50'), file)).not.toEqual([])
    },
  )
})
