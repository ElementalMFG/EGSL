import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, posix } from 'node:path'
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
  'app/layout.tsx': 'the frame of every page',
  'app/not-found.tsx': 'an address that does not exist',
  'app/global-error.tsx': 'a fault of the frame',
  'app/(site)/layout.tsx': 'header and footer, with public settings',
  'app/(site)/error.tsx': 'a fault of a page',
  'app/(site)/page.tsx': 'home',
  'app/(site)/contact/page.tsx': 'contact',
  'app/(site)/(auth)/login/page.tsx': 'the way in; who is signed in already goes straight on',
  'app/(site)/(auth)/login/admin/page.tsx':
    'shows an admin their own next step by readAccess() and leads everybody else on',
  'app/(site)/(auth)/login/code/page.tsx':
    'the way in, after an email: shows the address of the sealed cookie only',
  'app/(site)/(auth)/auth/confirm/page.tsx':
    'the way in, by a link: shows nothing about it and uses nothing up',
  'app/(site)/(auth)/signup/page.tsx': 'registering; shows the address of the sealed cookie only',
  'app/(site)/(auth)/reset-password/page.tsx':
    'a forgotten password; shows the address of the sealed cookie, or the own one of who is signed in',
  'app/(site)/(auth)/auth/signed-out-everywhere/page.tsx':
    'a sealed link: shows nothing about it, and opening does nothing',
  'lib/auth/actions.ts signIn': 'the way in',
  'lib/auth/actions.ts continueWith': 'the way in: leads to a provider that is set up',
  'lib/auth/actions.ts giveEmailCode': 'the way in: a code, for the address of the sealed cookie',
  'lib/auth/actions.ts sendCodeAgain':
    'the way in: an email to the address of the sealed cookie, within limits',
  'lib/auth/actions.ts confirmLink': 'the way in: the press that uses the link of an email up',
  'lib/auth/actions.ts sendLinkAgain': 'the way in: an email to the address sealed in a link, within limits',
  'lib/auth/actions.ts askToSignUp':
    'registering: an email, within limits, the same answer for every address',
  'lib/auth/actions.ts register': 'registering: a code, for the address of the sealed cookie',
  'lib/auth/actions.ts askToReset': 'a forgotten password: an email, within limits, the same answer for all',
  'lib/auth/actions.ts giveResetCode': 'a forgotten password: a code, for the address of the sealed cookie',
  'lib/auth/actions.ts signOutByLink': 'a sealed link, which can only sign its person out',
  'lib/auth/actions.ts confirmAddress': 'a sealed link, sent only to the new address, which it proves',
  'lib/auth/actions.ts giveAdminPassword': 'a way in: checks a password, for the person of the session only',
  'lib/auth/actions.ts giveSetupCode': 'before an admin is in: admin-apps.ts checks the session and its step',
  'lib/auth/actions.ts giveAppCode': 'before an admin is in: admin-apps.ts checks the session and its step',
  'lib/auth/actions.ts addSetupApp': 'before an admin is in: admin-apps.ts checks the session and its step',
  'app/auth/account/route.ts GET': 'tells by readAccess() who is asking, and nobody else',
  'app/auth/callback/route.ts GET':
    'the way in: back from a provider, for the browser that holds the sealed cookie of the start',
  'app/auth/cookies/route.ts GET': 'whether cookies come back; leads on by readAccess(), and tells nothing',
  'app/auth/sign-out/route.ts POST': 'signs this browser out, and nothing else',
  'app/api/jobs/tick/route.ts POST': 'the clock, which brings a secret (tests/jobs/tick.test.ts)',
  // Samples, only built with ENABLE_REFERENCE_PAGE.
  'app/design/layout.tsx': 'reference page',
  'app/design/page.tsx': 'reference page',
  'app/design/admin/layout.tsx': 'reference page',
  'app/design/admin/page.tsx': 'reference page',
  'app/design/admin/[section]/page.tsx': 'reference page',
  'app/design/admin/[section]/page.tsx generateMetadata': 'reference page',
  'app/design/admin/fault/error.tsx': 'reference page',
  'app/design/admin/fault/page.tsx': 'reference page',
  'app/design/admin/loading/page.tsx': 'reference page',
  'app/design/faults/frame/page.tsx': 'reference page',
  'app/design/faults/page/error.tsx': 'reference page',
  'app/design/faults/page/layout.tsx': 'reference page',
  'app/design/faults/page/page.tsx': 'reference page',
  'app/design/faults/section/page.tsx': 'reference page',
  'app/design/frame/page.tsx': 'reference page',
  'app/design/frame/filled/page.tsx': 'reference page',
  'app/design/sign-in/page.tsx': 'reference page',
  'app/design/sparkle/page.tsx': 'reference page',
}

/** Open to everybody who is signed in, outside /customer, each with its reason. All others need an admin. */
const SIGNED_IN: Record<string, string> = {
  'lib/auth/actions.ts setNewPassword': 'after the code or the link of an email: their own password',
  'lib/auth/actions.ts saveName': 'the account page: their own name',
  'lib/auth/actions.ts changePassword': 'the account page: their own password',
  'lib/auth/actions.ts signOutElsewhere': 'the account page: their own other devices',
}

/** Modules that use the secret key, and the only files that may import each (constitution VII). */
const SECRET_KEY: Record<string, string[]> = {
  'lib/supabase/admin': [
    'lib/auth/service-client.ts',
    'lib/jobs/database.ts',
    'lib/storage/private-files.ts',
  ],
  // session.ts: a renewal must name the visitor, which the service believes only with the secret key.
  // robots.ts counts the tries of a visitor and hands out only yes or no.
  'lib/auth/service-client': [
    'lib/auth/robots.ts',
    'lib/auth/service.ts',
    'lib/auth/session.ts',
    'lib/auth/visit.ts',
  ],
  // visit.ts hands out a client with the key; the other two can sign people in and add admins' apps.
  'lib/auth/visit': ['lib/auth/admin-apps.ts', 'lib/auth/providers.ts', 'lib/auth/service.ts'],
  'lib/auth/admin-apps': ['lib/auth/actions.ts', 'lib/auth/service.ts'],
  'lib/auth/providers': ['app/auth/callback/route.ts', 'lib/auth/actions.ts'],
  'lib/jobs/database': ['lib/email/send.ts', 'lib/jobs/kinds.ts', 'lib/jobs/run.ts'],
}
const READS_THE_KEY = ['lib/env/schema.ts', 'lib/supabase/admin.ts', 'lib/auth/service-client.ts']
/** These only fetch the token of the session, which the database then checks. */
const FETCHES_THE_TOKEN = ['lib/auth/session.ts', 'lib/auth/visit.ts']

type Source = { path: string; text: string }

/** What stands in for an admin page that failed. It cannot ask anybody, so it may hold nothing. */
const STAND_IN = 'app/admin/error.tsx'
const HARMLESS = /^(react|next\/(link|error)|lucide-react|@\/components\/(ui|blocks)\/[\w-]+)$/
const holdsNothing = ({ path, text }: Source) =>
  path === STAND_IN &&
  !/\b(async|await|fetch|process)\b/.test(text) &&
  importsOf(path, text).every((from) => HARMLESS.test(from))

/** What is wrong with these entries, in words. */
function faults(files: Source[], open: Record<string, string>, signedIn: Record<string, string> = {}) {
  const entries = files.filter((file) => !holdsNothing(file)).flatMap(({ path, text }) => scan(path, text))
  const names = new Set(entries.map(({ name }) => name))
  return [
    ...entries.flatMap(({ name, area, guard }) => {
      if (area !== 'admin' && name in open) return []
      if (guard === null) return [`${name}: on no list and without a guard`]
      if (guard === 'requireAdmin' || area === 'customer' || (area !== 'admin' && name in signedIn)) return []
      return [`${name}: open to every customer, and not on the list of those`]
    }),
    ...Object.keys({ ...open, ...signedIn })
      .filter((name) => !names.has(name))
      .map((name) => `${name}: on the list but gone`),
  ]
}

/** Imports of a module with the secret key from a file that is not on its list. */
function keyFaults(files: Source[]) {
  return files.flatMap(({ path, text }) =>
    importsOf(path, text).flatMap((from) => {
      const target = from.startsWith('@/')
        ? from.slice(2)
        : from.startsWith('.')
          ? posix.join(posix.dirname(path), from)
          : from
      const used = target.replace(/\.[jt]sx?$/, '')
      return SECRET_KEY[used] && !SECRET_KEY[used].includes(path) ? [`${path}: ${used}`] : []
    }),
  )
}

it('every page, route and server function is public on purpose or guarded', () => {
  expect(faults(SOURCES, PUBLIC, SIGNED_IN)).toEqual([])
})

describe('the check itself', () => {
  const guard = "import { requireUser, requireAdmin } from '@/lib/auth/access'\n"
  const check = (path: string, text: string) => faults([{ path, text }], {})
  const page = (body: string, given = '') => `export default async function Page(${given}) { ${body} }`

  it.each([
    ['app/customer/page.tsx', page('await requireUser(); return null')],
    ['app/(site)/customer/a/page.tsx', page('const me = await requireUser(); return me.id')],
    ['app/a/page.tsx', `async function Page() { await requireAdmin(); return 1 }\nexport default Page`],
    ['app/(site)/admin/page.tsx', page("'use memo'; await requireAdmin(); return null")],
    [
      'app/admin/[id]/page.tsx',
      page(
        'const { id } = await props.params; const q = await props.searchParams; await requireAdmin()',
        'props',
      ),
    ],
    [
      'app/admin/[id]/page.tsx',
      page(
        'const { id } = await params; await searchParams; await requireAdmin()',
        '{ params, searchParams }',
      ),
    ],
    [
      'app/a/route.ts',
      'export async function GET(request, { params }) { await params; await requireAdmin() }',
    ],
    ['app/a/route.ts', 'let calls = 0\nexport async function GET() { await requireAdmin(); calls += 1 }'],
    ['app/a/route.ts', 'export async function GET() { await requireAdmin(); return new Response() }'],
    ['lib/a.ts', "export const save = async () => { 'use server'; await requireAdmin() }"],
    ['lib/a.ts', 'export const notCalledByBrowsers = async () => {}'],
    ['components/page.tsx', 'export default function NoPage() { return null }'],
  ])('accepts a guarded %s', (path, text) => {
    expect(check(path, guard + text)).toEqual([])
  })

  it.each([
    ['a page without one', 'app/a/page.tsx', 'export default function Page() { return null }'],
    ['one that is not awaited', 'app/a/page.tsx', page('requireAdmin(); return null')],
    ['one inside a condition', 'app/a/page.tsx', page('if (x) { await requireAdmin() } return 1')],
    ['one in a callback', 'app/a/page.tsx', page('const f = async () => { await requireAdmin() }; return f')],
    ['one after a return', 'app/a/page.tsx', page('if (x) return 1; await requireAdmin(); return 2')],
    ['one after a call', 'app/a/page.tsx', page('await wipe(); await requireAdmin()')],
    [
      'one after a call in the same line',
      'app/a/page.tsx',
      page('const a = await wipe(), me = await requireAdmin()'),
    ],
    ['one after a return in a block', 'app/a/page.tsx', page('{ if (x) return 1 } await requireAdmin()')],
    ['one after a return in a try', 'app/a/page.tsx', page('try { return 1 } catch {} await requireAdmin()')],
    [
      'one after a return in a switch',
      'app/a/page.tsx',
      page('switch (x) { case 1: return 1 } await requireAdmin()'),
    ],
    ['one that came as an argument', 'app/a/page.tsx', page('await requireAdmin()', '{ requireAdmin }')],
    [
      'one that is made in the function',
      'app/a/page.tsx',
      page('await requireAdmin(); function requireAdmin() {}'),
    ],
    ['a call among the arguments', 'app/a/page.tsx', page('await requireAdmin()', 'a = wipe()')],
    ['a generator', 'app/a/page.tsx', 'export default async function* Page() { await requireAdmin() }'],
    ['one only in a comment', 'app/a/page.tsx', page('/* await requireAdmin() */ return 1')],
    ['the wrong one below /admin', 'app/admin/a/page.tsx', page('await requireUser(); return 1')],
    ['the wrong one in a group', 'app/(site)/admin/a/page.tsx', page('await requireUser()')],
    ['the wrong one in groups', 'app/(a)/@b/(c)/admin/page.tsx', page('await requireUser()')],
    ['the wrong one on an intercepted page', 'app/a/(...)admin/page.tsx', page('await requireUser()')],
    ['the wrong one below /admin written otherwise', 'app/%61dmin/page.tsx', page('await requireUser()')],
    ['a page for customers on no list', 'app/a/page.tsx', page('await requireUser()')],
    [
      'an action in lib/ that lets customers in',
      'lib/team.ts',
      `'use server'\n${guard}export async function a() { await requireUser() }`,
    ],
    [
      'an action in components/ that lets customers in',
      'components/a.tsx',
      "export const a = async () => { 'use server'; await requireUser() }",
    ],
    [
      'the title of a page',
      'app/a/page.tsx',
      `export async function generateMetadata() { return read() }\n${page('await requireAdmin()')}`,
    ],
    [
      'one method of a route',
      'app/a/route.ts',
      'export async function GET() { await requireAdmin() }\nexport async function POST() {}',
    ],
    ['a route from elsewhere', 'app/a/route.ts', "export { GET } from './other'"],
    ['a page from elsewhere', 'app/a/page.tsx', "export { default } from './other'"],
    ['a page of the old router', 'pages/api/a.ts', 'export default function handler() {}'],
    ['a page below src/', 'src/app/a/page.tsx', 'export default function Page() { return null }'],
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
    // A directive comes before the imports.
    expect(check(path, text.startsWith("'use server'") ? text : guard + text)).toHaveLength(1)
  })

  it.each([
    ...['default', 'layout', 'template', 'loading', 'error', 'global-error', 'not-found', 'forbidden'],
    ...['unauthorized', 'global-not-found', 'opengraph-image', 'opengraph-image2', 'twitter-image', 'icon'],
    ...['icon1', 'apple-icon', 'sitemap', 'robots', 'manifest'],
  ])('finds the special file %s', (name) => {
    expect(check(`app/a/${name}.tsx`, 'export default function It() { return read() }')).toHaveLength(1)
  })

  const real = 'async () => { await requireAdmin() }'
  it.each([
    ['taken out of an object', 'export const { GET, POST } = handlers', ['GET', 'POST']],
    ['renamed', 'export const { read: GET, write: { now: POST } } = handlers', ['GET', 'POST']],
    ['with a default', `export const { GET = ${real} } = handlers`, ['GET']],
    ['taken out of an array', 'export const [GET, , ...[POST]] = handlers', ['GET', 'POST']],
    ['taken out and then exported', 'const { GET } = handlers\nexport { GET }', ['GET']],
    ['assigned again', `export let GET = ${real}\nGET = other`, ['GET']],
    ['assigned again in a pattern', `let GET = ${real}\nexport { GET }\n;({ a: GET } = handlers)`, ['GET']],
    ['assigned again in a loop', `export let GET = ${real}\nfor (GET of handlers) {}`, ['GET']],
    [
      'a function assigned again',
      `export async function GET() { await requireAdmin() }\nGET = other`,
      ['GET'],
    ],
    ['exports.GET', 'exports.GET = other', ['GET']],
    ['module.exports.GET', 'module.exports.GET = other', ['GET']],
    ['module.exports', 'module.exports = handlers', ['*']],
    ['exports in another way', "Object.assign(exports, handlers); exports['GET'] = other", ['*']],
  ])('finds the methods of a route: %s', (_, text, names) => {
    const found = check('app/a/route.js', guard + text).map((fault) => fault.split(':')[0])
    expect(found.toSorted()).toEqual(names.map((name) => `app/a/route.js ${name}`))
  })

  it.each([
    ['of a call', 'await wipe().params; await requireAdmin()', 'props'],
    ['of something else', 'await other.params; await requireAdmin()', 'props'],
    ['from outside the function', 'await params; await requireAdmin()', 'props'],
    ['of a deeper thing', 'await props.a.params; await requireAdmin()', 'props'],
    ['of another argument', 'await params; await requireAdmin()', '{ other: params }'],
  ])('allows no params %s before the guard', (_, body, given) => {
    expect(check('app/a/page.tsx', guard + page(body, given))).toHaveLength(1)
  })

  it('finds one action of a file, also when it is a constant or given on', () => {
    const text = `'use server'\n${guard}export async function a() { await requireAdmin() }\nexport const b = async () => {}\nexport * from './c'`
    expect(check('lib/actions.ts', text).map((fault) => fault.split(':')[0])).toEqual([
      'lib/actions.ts b',
      'lib/actions.ts *',
    ])
  })

  it.each([
    'async function requireAdmin() {}\n',
    "import { requireAdmin } from '@/lib/other'\n",
    "import { requireUser as requireAdmin } from '@/lib/auth/access'\n",
  ])('is not taken in by a guard of the same name: %s', (start) => {
    expect(check('app/a/page.tsx', start + page('await requireAdmin(); return 1'))).toHaveLength(1)
  })

  it('lets no list open what is below /admin', () => {
    const file = { path: 'app/(site)/admin/page.tsx', text: guard + page('await requireUser()') }
    expect(faults([file], { [file.path]: 'no' }, { [file.path]: 'no' })).toHaveLength(1)
  })

  it('lets what stands in for an admin page hold nothing but its own words', () => {
    const standIn = (path: string, text: string) => check(path, text)
    const plain = "import { Skeleton } from '@/components/ui/skeleton'\nexport default () => Skeleton({})"
    expect(standIn('app/admin/error.tsx', plain)).toEqual([])
    expect(standIn('app/admin/team/error.tsx', plain)).toHaveLength(1)
    expect(standIn('app/admin/page.tsx', plain)).toHaveLength(1)
    for (const text of [
      `import { read } from '@/lib/auth/team'\n${plain}`,
      `import { Admins } from '@/components/admin/admins'\n${plain}`,
      'export default async function Loading() { return fetch(x) }',
    ]) {
      expect(standIn('app/admin/error.tsx', text)).toHaveLength(1)
    }
  })

  it('finds an entry of a list that is gone', () => {
    expect(faults([], { 'app/gone/page.tsx': 'was here' })).toEqual([
      'app/gone/page.tsx: on the list but gone',
    ])
  })

  it('reads folders that are new', () => {
    const root = mkdtempSync(join(tmpdir(), 'guards-'))
    try {
      for (const folder of ['features/team', 'tests', 'features/node_modules/x']) {
        mkdirSync(join(root, folder), { recursive: true })
        writeFileSync(join(root, folder, 'actions.ts'), "'use server'\nexport async function a() {}")
      }
      expect(sources(root).map(({ path }) => path)).toEqual(['features/team/actions.ts'])
    } finally {
      rmSync(root, { recursive: true })
    }
  })
})

describe('the secret key', () => {
  it('is used only where constitution VII allows it', () => {
    expect(keyFaults(SOURCES)).toEqual([])
  })

  it('has no file on its lists that does not use it', () => {
    const using = (module: string, path: string) => {
      const file = SOURCES.find((source) => source.path === path)
      return !!file && importsOf(path, file.text).some((from) => from.endsWith(module.split('/').at(-1)!))
    }
    for (const [module, allowed] of Object.entries(SECRET_KEY)) {
      expect(allowed.filter((path) => !using(module, path))).toEqual([])
    }
  })

  const strangers = Object.keys(SECRET_KEY).flatMap((module) => [
    [module, `@/${module}`],
    [module, `../../${module}.ts`],
  ])

  it.each(strangers)('is out of reach of a new file through %s (%s)', (module, from) => {
    for (const text of [
      `import { x } from '${from}'`,
      `export * from '${from}'`,
      `await import('${from}')`,
    ]) {
      expect(keyFaults([{ path: 'lib/probe/x.ts', text }])).toEqual([`lib/probe/x.ts: ${module}`])
    }
  })

  it('is read from the environment in no other place', () => {
    const reading = SOURCES.filter(({ text }) => text.includes('SUPABASE_SECRET_KEY')).map(({ path }) => path)
    expect(reading.toSorted()).toEqual(READS_THE_KEY.toSorted())
  })

  it('is refused by ESLint while typing, with the same lists', async () => {
    const eslint = new ESLint({ cwd: ROOT })
    const refused = async (path: string, from: string) => {
      const [result] = await eslint.lintText(`import * as x from '${from}'\nx()\n`, { filePath: ROOT + path })
      return result!.messages.some(({ ruleId }) => ruleId === 'no-restricted-imports')
    }
    for (const [module, allowed] of Object.entries(SECRET_KEY)) {
      for (const from of [`@/${module}`, `../../${module}.ts`]) {
        expect([module, await refused('lib/probe/x.ts', from)]).toEqual([module, true])
      }
      const neighbour = posix.join(posix.dirname(module), 'x.ts')
      expect([module, await refused(neighbour, `./${posix.basename(module)}`)]).toEqual([module, true])
      const everybody = new Set(Object.values(SECRET_KEY).flat())
      for (const path of everybody) {
        expect([path, module, await refused(path, `@/${module}`)]).toEqual([
          path,
          module,
          !allowed.includes(path),
        ])
      }
    }
  }, 60_000)
})

describe('getSession(), which believes the cookie', () => {
  it('is refused by ESLint', async () => {
    const eslint = new ESLint({ cwd: ROOT })
    for (const path of [
      'lib/probe/x.ts',
      'app/a/page.tsx',
      'app/api/a/route.ts',
      'lib/payments/x.ts',
      'proxy.ts',
    ]) {
      const [result] = await eslint.lintText('await auth.getSession()\n', { filePath: ROOT + path })
      expect([path, result!.messages.map(({ ruleId }) => ruleId)]).toEqual([
        path,
        ['no-restricted-properties'],
      ])
    }
  }, 60_000)

  it('is allowed in two places, each with its reason', () => {
    const allowed = SOURCES.filter(({ text }) => /eslint-disable.*no-restricted-properties/.test(text))
    expect(allowed.map(({ path }) => path).toSorted()).toEqual(FETCHES_THE_TOKEN.toSorted())
    for (const { text } of allowed) {
      expect(text.match(/eslint-disable.*no-restricted-properties.*/g)).toEqual([
        expect.stringMatching(/^eslint-disable-next-line no-restricted-properties -- \S.{20,}/),
      ])
    }
  })
})
