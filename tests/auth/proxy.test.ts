// First: Next.js puts what its own modules look for onto the global object.
import 'next/dist/server/node-environment-baseline'
import { NextRequest } from 'next/server'
import {
  getRewrittenUrl,
  unstable_doesMiddlewareMatch as runsFor,
  unstable_getResponseFromNextConfig as routeBy,
} from 'next/experimental/testing/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  fakeService,
  fastLimits,
  frozen,
  readCookie,
  refusal,
  SECRET,
  session,
  SESSION_COOKIE,
  sessionCookie,
  stubEnvironment,
  unreachable,
  VISITOR,
} from './fake-service'

// 006 T018, T019: proxy.ts (research R4, R5).

let service: ReturnType<typeof fakeService>
const SITE = 'http://localhost:3000'

async function ask(
  path: string,
  { cookies = [] as { name: string; value: string }[], method = 'GET', headers = {} } = {},
) {
  const { proxy } = await import('@/proxy')
  const request = new NextRequest(new URL(path, SITE), {
    method,
    headers: {
      'x-forwarded-for': VISITOR,
      cookie: cookies.map(({ name, value }) => `${name}=${value}`).join('; '),
      ...headers,
    },
  })
  const response = await proxy(request)
  const location = response.headers.get('location')
  const overridden = response.headers.get('x-middleware-override-headers')?.split(',') ?? []
  return {
    response,
    status: response.status,
    to: location && location.replace(SITE, ''),
    cache: response.headers.get('cache-control'),
    set: response.cookies.get(SESSION_COOKIE),
    /** A header as the page receives it. */
    forwarded: (name: string) =>
      overridden.includes(name) ? response.headers.get(`x-middleware-request-${name}`) : null,
  }
}
const signedIn = [sessionCookie()]
const runOut = () => [sessionCookie(session({}, -60))]

beforeEach(() => {
  vi.resetModules()
  stubEnvironment()
  service = fakeService()
  vi.stubGlobal('fetch', service.fetch)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('a link from an email', () => {
  it.each(['GET', 'HEAD'])('leaves the address at once and is kept sealed (%s)', async (method) => {
    const { status, to, cache, response } = await ask(
      '/auth/confirm?token=hashed-token&kind=reset&next=%2Fcontact&again=sealed',
      { method, cookies: signedIn },
    )
    expect([status, to, cache]).toEqual([307, '/auth/confirm', 'private, no-store'])
    expect(response.headers.get('referrer-policy')).toBe('no-referrer')
    const kept = response.cookies.get('eg-link')
    expect(kept).toMatchObject({ httpOnly: true, sameSite: 'lax' })
    expect(kept?.value).not.toContain('hashed-token')
    expect(service.calls).toHaveLength(0)
  })

  it('opens its page without one', async () => {
    const { status, response } = await ask('/auth/confirm')
    expect([status, response.cookies.get('eg-link')]).toEqual([200, undefined])
    expect(response.headers.get('referrer-policy')).toBe('no-referrer')
  })

  it('is looked for on its own page only', async () => {
    expect((await ask('/contact?token=something')).status).toBe(200)
  })
})

describe('a visitor without a session', () => {
  it('gets public pages without any call, and they stay cacheable', async () => {
    const { status, cache, response } = await ask('/')
    expect([status, cache, response.headers.get('set-cookie')]).toEqual([200, null, null])
    expect(service.calls).toHaveLength(0)
  })

  it.each([
    ['/customer', '/login?next=%2Fcustomer'],
    ['/admin/team?tab=1', '/login?next=%2Fadmin%2Fteam%3Ftab%3D1'],
    ['/%61dmin', '/login?next=%2F%2561dmin'],
    ['/admin/does-not-exist', '/login?next=%2Fadmin%2Fdoes-not-exist'],
  ])('is led from %s to the sign-in page', async (path, to) => {
    const answer = await ask(path)
    expect([answer.status, answer.to, answer.cache]).toEqual([307, to, 'private, no-store'])
    expect(service.calls).toHaveLength(0)
  })

  it('gets names that only begin alike', async () => {
    for (const path of ['/customers', '/administration']) expect((await ask(path)).to).toBeNull()
  })

  it.each(['/login', '/login/code', '/signup', '/reset-password', '/auth/confirm'])(
    'gets %s, which nobody may keep',
    async (path) => {
      const answer = await ask(path)
      expect([answer.to, answer.cache]).toEqual([null, 'private, no-store'])
    },
  )

  it('does not send a form again when it is led away', async () => {
    expect((await ask('/customer', { method: 'POST' })).status).toBe(303)
  })

  it('reaches the action, which checks for itself and can lead the page on', async () => {
    const answer = await ask('/customer', { method: 'POST', headers: { 'next-action': 'x' } })
    expect([answer.to, answer.forwarded('x-eg-page')]).toEqual([null, '/customer'])
    // Only a real action: this header is easily typed.
    expect((await ask('/customer', { headers: { 'next-action': 'x' } })).to).toContain('/login')
  })

  it('cannot name the page or hide one', async () => {
    const answer = await ask('/contact', { headers: { 'x-eg-page': '/evil', 'x-eg-hidden': '1' } })
    expect(answer.forwarded('x-eg-page')).toBe('/contact')
    expect(answer.forwarded('x-eg-hidden')).toBeNull()
  })
})

describe('a session', () => {
  it('that is still good costs a public page no call', async () => {
    const answer = await ask('/', { cookies: signedIn })
    expect(service.calls).toHaveLength(0)
    expect([answer.set, answer.cache]).toEqual([undefined, null])
  })

  it('that has run out is renewed for the browser and for the page', async () => {
    service.on('POST auth/token?refresh_token', session())
    const answer = await ask('/', { cookies: runOut() })
    expect(answer.set).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/' })
    expect(answer.set?.maxAge).toBeUndefined()
    expect(answer.cache).toContain('no-store')
    const forwarded = new RegExp(`${SESSION_COOKIE}=([^;]+)`).exec(answer.forwarded('cookie') ?? '')
    expect(readCookie(forwarded![1]!)).toEqual(readCookie(answer.set!.value))
    const [call] = service.calls
    expect(call?.headers.get('sb-forwarded-for')).toBe(VISITOR)
    expect(call?.headers.get('apikey')).toBe(SECRET)
  })

  it('keeps the choice of "Stay signed in" when it is renewed', async () => {
    service.on('POST auth/token?refresh_token', session())
    const answer = await ask('/', { cookies: [...runOut(), { name: 'eg-stay', value: '1' }] })
    expect(answer.set?.maxAge).toBeGreaterThan(30 * 86_400)
    // The choice itself too, or it would end 180 days after it was made, also for somebody who comes weekly.
    expect(answer.response.cookies.get('eg-stay')).toMatchObject({
      value: '1',
      maxAge: answer.set?.maxAge,
      httpOnly: true,
    })
  })

  it('that the service refuses to renew is removed', async () => {
    service.on('POST auth/token?refresh_token', () => refusal(400, 'refresh_token_not_found'))
    const answer = await ask('/customer', { cookies: runOut() })
    expect(answer.to).toBe('/login?next=%2Fcustomer')
    expect(answer.set).toMatchObject({ value: '', maxAge: 0 })
  })

  it.each([
    ['cannot be reached', unreachable],
    ['has a fault', () => refusal(503, 'unexpected_failure')],
    ['has too many renewals', () => refusal(429, 'over_request_rate_limit')],
  ])('survives when the service %s, and public pages work', async (_, answer) => {
    service.on('POST auth/token?refresh_token', answer)
    const home = await ask('/', { cookies: runOut() })
    expect([home.status, home.to, home.set]).toEqual([200, null, undefined])
    // One try, or every page would wait; and the page itself does not try again.
    expect(service.calls).toHaveLength(1)
    expect(home.forwarded('cookie') ?? '').not.toContain(SESSION_COOKIE)

    const account = await ask('/customer', { cookies: runOut() })
    expect([account.to, account.set]).toEqual(['/login?next=%2Fcustomer', undefined])
  })

  it('holds up a public page for a moment only when the service hangs', async () => {
    const limits = fastLimits()
    service.on('POST auth/token?refresh_token', frozen)
    const home = await ask('/', { cookies: runOut() })
    expect([home.status, home.set]).toEqual([200, undefined])
    expect(limits).toEqual([1500])
    await ask('/customer', { cookies: runOut() })
    expect(limits[1]).toBeGreaterThan(1500)
  })

  it.each(['base64-%%%', 'nonsense'])('with the value %j breaks no page and is removed', async (value) => {
    const answer = await ask('/', { cookies: [{ name: SESSION_COOKIE, value }] })
    expect(answer.status).toBe(200)
    expect(service.calls).toHaveLength(0)
  })
})

describe('/customer', () => {
  it('opens for everybody who is signed in', async () => {
    const answer = await ask('/customer', { cookies: signedIn })
    expect([answer.to, answer.cache]).toEqual([null, 'private, no-store'])
  })

  it('ends a session that the database does not know any more', async () => {
    for (const ended of ['none', () => refusal(401, 'PGRST301')]) {
      service.on('POST rpc/my_access', ended)
      const answer = await ask('/customer', { cookies: signedIn })
      expect(answer.to).toBe('/login?next=%2Fcustomer')
      expect(answer.set).toMatchObject({ value: '', maxAge: 0 })
    }
  })

  it('keeps the session when the database does not answer', async () => {
    service.on('POST rpc/my_access', unreachable)
    const answer = await ask('/customer', { cookies: signedIn })
    expect([answer.to, answer.set]).toEqual(['/login?next=%2Fcustomer', undefined])
  })
})

describe('/admin', () => {
  it('opens for an admin with one call, which also notes the use', async () => {
    service.on('POST rpc/touch_admin_session', true)
    const answer = await ask('/admin/team', { cookies: signedIn })
    expect([answer.to, answer.cache]).toEqual([null, 'private, no-store'])
    expect(answer.forwarded('x-eg-hidden')).toBeNull()
    expect(service.whats()).toEqual(['POST rpc/touch_admin_session'])
  })

  it.each(['/admin', '/admin/team', '/admin/does-not-exist', '/%61dmin', '/admin%2Fteam'])(
    'does not exist for a customer at %s, and nothing in the answer says more',
    async (path) => {
      const answer = await ask(path, { cookies: signedIn })
      expect([answer.status, answer.to, answer.cache]).toEqual([200, null, null])
      // next.config.ts turns this into an address that does not exist.
      expect(answer.forwarded('x-eg-hidden')).toBe('1')
      expect(answer.response.headers.has('x-middleware-rewrite')).toBe(false)
      const { default: nextConfig } = await import('@/next.config')
      const routed = await routeBy({
        url: new URL(path, SITE).href,
        nextConfig,
        headers: { 'x-eg-hidden': '1' },
      })
      expect(getRewrittenUrl(routed)).toBe(`${SITE}/page-not-found`)
    },
  )

  it.each(['admin_password', 'admin_setup_code', 'admin_apps', 'admin_code'])(
    'leads an admin at %s to the next step',
    async (access) => {
      service.on('POST rpc/my_access', access)
      const answer = await ask('/admin/team', { cookies: signedIn })
      expect(answer.to).toBe('/login/admin?next=%2Fadmin%2Fteam')
    },
  )

  it('waits only once for a database that does not answer', async () => {
    service.on('POST rpc/touch_admin_session', unreachable)
    expect((await ask('/admin', { cookies: signedIn })).to).toBe('/login?next=%2Fadmin')
    expect(service.calls).toHaveLength(1)
  })

  it('leads to the sign-in page when nobody can tell who it is', async () => {
    for (const fault of [unreachable, () => Response.json('something new')]) {
      service.on('POST rpc/touch_admin_session', fault)
      service.on('POST rpc/my_access', fault)
      expect((await ask('/admin', { cookies: signedIn })).to).toBe('/login?next=%2Fadmin')
    }
  })
})

it('runs for pages, and always for the protected ones, but not for files', async () => {
  const { config } = await import('@/proxy')
  const runs = (url: string) => runsFor({ config, nextConfig: {}, url })
  for (const url of ['/', '/contact', '/admin', '/admin/x.png', '/customer/a/b', '/nowhere']) {
    expect([url, runs(url)]).toEqual([url, true])
  }
  for (const url of ['/_next/static/a.js', '/_next/image', '/icon.png', '/media/a.webp']) {
    expect([url, runs(url)]).toEqual([url, false])
  }
})
