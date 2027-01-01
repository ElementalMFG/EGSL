import { fileURLToPath } from 'node:url'
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'
import { importsOf, scan, sources } from './guard-scan'

// 006 T017: every page, route and server function is on this list or asks who is calling (FR-001, SC-002),
// and the secret key is used only in the places of constitution VII (FR-018).

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const SOURCES = sources(ROOT)

/** Open to everybody, each with its reason. An entry that is gone must leave the list. */
const PUBLIC: Record<string, string> = {
  'app/(site)/page.tsx': 'home',
  'app/(site)/contact/page.tsx': 'contact',
  'app/api/jobs/tick/route.ts POST': 'the clock, which brings a secret (tests/jobs/tick.test.ts)',
  'app/design/page.tsx': 'reference page, only built with ENABLE_REFERENCE_PAGE',
  'app/design/admin/page.tsx': 'reference page',
  'app/design/admin/[section]/page.tsx': 'reference page',
  'app/design/faults/frame/page.tsx': 'reference page',
  'app/design/faults/page/page.tsx': 'reference page',
  'app/design/faults/section/page.tsx': 'reference page',
  'app/design/frame/page.tsx': 'reference page',
  'app/design/frame/filled/page.tsx': 'reference page',
  'app/design/sign-in/page.tsx': 'reference page',
  'app/design/sparkle/page.tsx': 'reference page',
}

/** Who may use the client with the secret key, and who may use the module built on it. */
const SECRET_KEY: Record<string, string[]> = {
  'lib/supabase/admin': [
    'lib/auth/service-client.ts',
    'lib/jobs/database.ts',
    'lib/storage/private-files.ts',
  ],
  'lib/auth/service-client': ['lib/auth/service.ts', 'lib/auth/session.ts'],
}
const READS_THE_KEY = ['lib/env/schema.ts', 'lib/supabase/admin.ts', 'lib/auth/service-client.ts']

/** What is wrong with these entries, in words. */
function faults(files: { path: string; text: string }[], open: Record<string, string>) {
  const entries = files.flatMap(({ path, text }) => scan(path, text))
  const names = new Set(entries.map(({ name }) => name))
  return [
    ...entries
      .filter(({ name, guard }) => guard === null && !(name in open))
      .map(({ name }) => `${name}: on no list and without a guard`),
    ...entries
      .filter(({ name, guard }) => name.startsWith('app/admin/') && guard !== 'requireAdmin')
      .map(({ name }) => `${name}: below /admin without requireAdmin()`),
    ...Object.keys(open)
      .filter((name) => !names.has(name))
      .map((name) => `${name}: on the list but gone`),
  ]
}

it('every page, route and server function is public on purpose or guarded', () => {
  expect(faults(SOURCES, PUBLIC)).toEqual([])
})

describe('the check itself', () => {
  const guard = "import { requireUser, requireAdmin } from '@/lib/auth/access'\n"
  const check = (path: string, text: string) => faults([{ path, text }], {})

  it.each([
    ['app/a/page.tsx', 'export default async function Page() { await requireUser(); return null }'],
    [
      'app/a/page.tsx',
      'async function Page() { const me = await requireUser(); return me.id }\nexport default Page',
    ],
    ['app/admin/page.tsx', 'export default async function Page() { await requireAdmin(); return null }'],
    ['app/a/route.ts', 'export async function GET() { await requireUser(); return new Response() }'],
    ['lib/a.ts', "export const save = async () => { 'use server'; await requireUser() }"],
    ['lib/a.ts', 'export const notCalledByBrowsers = async () => {}'],
  ])('accepts a guarded %s', (path, text) => {
    expect(check(path, guard + text)).toEqual([])
  })

  it.each([
    ['a page without one', 'app/a/page.tsx', 'export default function Page() { return null }'],
    [
      'one that is not awaited',
      'app/a/page.tsx',
      'export default async function Page() { requireUser(); return null }',
    ],
    [
      'one inside a condition',
      'app/a/page.tsx',
      'export default async function Page() { if (x) { await requireUser() } return 1 }',
    ],
    [
      'one in a callback',
      'app/a/page.tsx',
      'export default async function Page() { const f = async () => { await requireUser() }; return f }',
    ],
    [
      'one after a return',
      'app/a/page.tsx',
      'export default async function Page() { if (x) return 1; await requireUser(); return 2 }',
    ],
    [
      'one only in a comment',
      'app/a/page.tsx',
      'export default async function Page() { /* await requireUser() */ return 1 }',
    ],
    [
      'the wrong one below /admin',
      'app/admin/a/page.tsx',
      'export default async function Page() { await requireUser(); return 1 }',
    ],
    [
      'one method of a route',
      'app/a/route.ts',
      'export async function GET() { await requireUser() }\nexport async function POST() {}',
    ],
    ['a route from elsewhere', 'app/a/route.ts', "export { GET } from './other'"],
    ['a page from elsewhere', 'app/a/page.tsx', "export { default } from './other'"],
    [
      'an inline action',
      'components/a.tsx',
      "export function Form() { async function save() { 'use server'; x() } return save }",
    ],
    [
      'an unnamed inline action',
      'components/a.tsx',
      "export const a = <form action={async () => { 'use server'; x() }} />",
    ],
  ])('finds %s', (_, path, text) => {
    expect(check(path, guard + text)).toHaveLength(1)
  })

  it('finds one action of a file, also when it is a constant or given on', () => {
    const text = `'use server'\n${guard}export async function a() { await requireUser() }\nexport const b = async () => {}\nexport * from './c'`
    expect(check('lib/actions.ts', text).map((fault) => fault.split(':')[0])).toEqual([
      'lib/actions.ts b',
      'lib/actions.ts *',
    ])
  })

  it('is not taken in by a guard of the same name', () => {
    const text =
      'async function requireUser() {}\nexport default async function Page() { await requireUser(); return 1 }'
    expect(check('app/a/page.tsx', text)).toHaveLength(1)
  })

  it('finds an entry of the list that is gone', () => {
    expect(faults([], { 'app/gone/page.tsx': 'was here' })).toEqual([
      'app/gone/page.tsx: on the list but gone',
    ])
  })
})

describe('the secret key', () => {
  const leadsTo = (from: string, target: string) => {
    if (from.startsWith('@/')) return from.slice(2).replace(/\.ts$/, '') === target
    // A relative import: its end is enough, as no other module has these names.
    return from.startsWith('.') && from.replace(/\.ts$/, '').endsWith(target.split('/').at(-1)!)
  }
  const users = (target: string) =>
    SOURCES.filter(({ path, text }) => importsOf(path, text).some((from) => leadsTo(from, target))).map(
      ({ path }) => path,
    )

  it.each(Object.entries(SECRET_KEY))(
    '%s is used only where constitution VII allows it',
    (target, allowed) => {
      expect(users(target).toSorted()).toEqual(allowed.toSorted())
    },
  )

  it('is read from the environment in no other place', () => {
    const reading = SOURCES.filter(({ text }) => text.includes('SUPABASE_SECRET_KEY')).map(({ path }) => path)
    expect(reading.toSorted()).toEqual(READS_THE_KEY.toSorted())
  })

  it('is refused by ESLint while typing', async () => {
    const eslint = new ESLint({ cwd: ROOT })
    const lint = async (filePath: string, code: string) => {
      const [result] = await eslint.lintText(code, { filePath })
      return result!.messages.filter(({ ruleId }) => ruleId === 'no-restricted-imports').length
    }
    for (const from of ['@/lib/supabase/admin', '../lib/supabase/admin.ts', '@/lib/auth/service-client']) {
      expect(await lint(`${ROOT}lib/settings/contact.ts`, `import * as x from '${from}'\nx()\n`)).toBe(1)
    }
    const allowed = "import * as x from '@/lib/supabase/admin'\nx()\n"
    expect(await lint(`${ROOT}lib/auth/service-client.ts`, allowed)).toBe(0)
  }, 60_000)
})
