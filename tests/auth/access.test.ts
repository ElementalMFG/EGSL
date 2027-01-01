import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cookieStore,
  EMAIL,
  fakeService,
  PERSON,
  refusal,
  session,
  SESSION,
  SESSION_COOKIE,
  sessionCookie,
  stubEnvironment,
  unreachable,
} from './fake-service'

// 006 T017: requireUser() and requireAdmin() for every answer of my_access() (FR-001, FR-003).

const request = vi.hoisted(() => ({ cookies: undefined as unknown, headers: new Headers() }))
vi.mock('next/headers', () => ({
  cookies: async () => request.cookies,
  headers: async () => request.headers,
}))

let service: ReturnType<typeof fakeService>
let cookies: ReturnType<typeof cookieStore>
const load = () => import('@/lib/auth/access')

/** What a guard does: the address it leads to, `not found`, or what it returns. */
async function outcome(run: () => Promise<unknown>) {
  try {
    return await run()
  } catch (error) {
    const { digest = '' } = error as { digest?: string }
    if (digest.startsWith('NEXT_REDIRECT')) return digest.split(';')[2]
    if (digest === 'NEXT_HTTP_ERROR_FALLBACK;404') return 'not found'
    throw error
  }
}

beforeEach(() => {
  vi.resetModules()
  stubEnvironment()
  service = fakeService()
  cookies = cookieStore()
  const { name, value } = sessionCookie()
  cookies.brought.set(name, value)
  request.cookies = cookies
  request.headers = new Headers({ 'x-eg-page': '/admin/team?tab=1' })
  vi.stubGlobal('fetch', service.fetch)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const LOGIN = '/login?next=%2Fadmin%2Fteam%3Ftab%3D1'
const STEP = '/login/admin?next=%2Fadmin%2Fteam%3Ftab%3D1'
const person = { id: PERSON, email: EMAIL }

it.each([
  ['none', LOGIN, LOGIN],
  ['customer', person, 'not found'],
  ['admin_password', person, STEP],
  ['admin_setup_code', person, STEP],
  ['admin_apps', person, STEP],
  ['admin_code', person, STEP],
  ['admin', person, { id: PERSON, sessionId: SESSION }],
  ['something new', LOGIN, LOGIN],
])('%s: requireUser() and requireAdmin()', async (access, forUser, forAdmin) => {
  service.on('POST rpc/my_access', access)
  const { requireUser, requireAdmin } = await load()
  expect(await outcome(requireUser)).toEqual(forUser)
  expect(await outcome(requireAdmin)).toEqual(forAdmin)
})

describe('a session that proves nothing', () => {
  const both = async () => {
    const { requireUser, requireAdmin } = await load()
    return [await outcome(requireUser), await outcome(requireAdmin)]
  }

  it('without a cookie asks nobody', async () => {
    cookies.brought.clear()
    expect(await both()).toEqual([LOGIN, LOGIN])
    expect(service.calls).toHaveLength(0)
  })

  it('with a changed token', async () => {
    service.on('POST rpc/my_access', 'admin')
    const forged = session()
    const [head, , signature] = forged.access_token.split('.')
    const claims = { sub: PERSON, aal: 'aal2', session_id: SESSION, exp: 4_000_000_000 }
    forged.access_token = [head, Buffer.from(JSON.stringify(claims)).toString('base64url'), signature].join(
      '.',
    )
    cookies.brought.set(SESSION_COOKIE, sessionCookie(forged).value)
    expect(await both()).toEqual([LOGIN, LOGIN])
    expect(service.whats()).not.toContain('POST rpc/my_access')
  })

  it.each(['base64-%%%', 'base64-aaaa', 'nonsense', '{}'])('with the cookie %j', async (value) => {
    cookies.brought.set(SESSION_COOKIE, value)
    expect(await both()).toEqual([LOGIN, LOGIN])
  })

  it('with a database that does not answer', async () => {
    service.on('POST rpc/my_access', unreachable)
    expect(await both()).toEqual([LOGIN, LOGIN])
    service.on('POST rpc/my_access', () => refusal(500, 'XX000'))
    expect(await both()).toEqual([LOGIN, LOGIN])
  })
})

it('tells the sign-in page that the service is down, so that it can say so', async () => {
  const { readAccess } = await load()
  expect(await readAccess()).toEqual({ access: 'customer', person: { ...person, sessionId: SESSION } })
  service.on('POST rpc/my_access', unreachable)
  expect(await readAccess()).toEqual({ access: 'down', person: null })
})

describe('the way back', () => {
  it.each([
    '/login',
    '/login/admin?next=/admin',
    '/signup',
    '/reset-password',
    '/auth/callback?code=x',
    '/auth/confirm',
    '/%6Cogin',
    '/api/jobs/tick',
    'https://elsewhere.test/',
    '//elsewhere.test',
    undefined,
  ])('never leads to %j, which would go in circles or away', async (next) => {
    const { safeNext } = await load()
    expect(safeNext(next)).toBe('/customer')
  })

  it.each(['/', '/contact?a=b#c', '/admin/team', '/logins', '/%E0%A4%A'])('may lead to %j', async (next) => {
    const { safeNext } = await load()
    expect(safeNext(next)).toBe(next)
  })

  it('is left out of the sign-in address when there is none', async () => {
    cookies.brought.clear()
    const { requireUser } = await load()
    for (const page of ['/login', '/auth/callback', null]) {
      request.headers = new Headers(page ? { 'x-eg-page': page } : {})
      expect(await outcome(requireUser)).toBe('/login')
    }
  })
})
