import { randomUUID } from 'node:crypto'
import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeService, fastLimits, frozen, stubEnvironment, unreachable, VISITOR } from './fake-service'

// 006 T037: lib/auth/robots.ts (FR-028, research R8). Replaced is only `fetch`, so no test reaches Cloudflare. When
// a visitor looks suspicious is counted by the database and tested with it in e2e/accounts/protection.spec.ts.

// Cloudflare's published test keys (developers.cloudflare.com/turnstile/troubleshooting/testing).
const KEYS = {
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
  TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
}
const CHECK = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX'
/** No address of a visitor is known (lib/auth/visitor.ts). */
const NOBODY = '0.0.0.0'

const passed = { success: true, 'error-codes': [], hostname: 'example.com' }
type Asked = { url: string; method: string; fields: Record<string, unknown> }

let asked: Asked[]
let logged: unknown[][]
let service: ReturnType<typeof fakeService>
let cloudflare: () => Response | Promise<Response>

/** What lib/auth/robots.ts has to offer. */
type Robots = {
  /** Whether Cloudflare vouches for this token: what the field `cf-turnstile-response` of a form brought. */
  passesRobotCheck(token: unknown, ip: string): Promise<boolean>
  /** Whether the forms show the check to this visitor. */
  needsRobotCheck(ip: string): Promise<boolean>
  /** The same two, for the visitor of this request. */
  passedRobotCheck(form: FormData): Promise<boolean>
  showsRobotCheck(): Promise<boolean>
}
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-forwarded-for': VISITOR }) }))
const load = () => vi.importActual<Robots>('@/lib/auth/robots')
/** Cloudflare takes a form as well as JSON. */
async function fieldsOf(request: Request): Promise<Record<string, unknown>> {
  return request.headers.get('content-type')?.includes('json')
    ? ((await request.json()) as Record<string, unknown>)
    : Object.fromEntries(await request.formData())
}

beforeEach(() => {
  vi.resetModules()
  stubEnvironment(KEYS)
  asked = []
  logged = []
  service = fakeService()
  cloudflare = () => Response.json(passed)
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input)
      if (!new URL(url).hostname.endsWith('cloudflare.com')) return service.fetch(input, init)
      const request = new Request(input, init)
      asked.push({ url, method: request.method, fields: await fieldsOf(request) })
      const { signal } = request
      return Promise.race([
        cloudflare(),
        new Promise<never>((_, reject) =>
          signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true }),
        ),
      ])
    }),
  )
  for (const method of ['error', 'warn', 'log', 'info'] as const) {
    vi.spyOn(console, method).mockImplementation((...words) => void logged.push(words))
  }
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('passesRobotCheck', () => {
  it('asks Cloudflare once, with the secret key and the token of the form', async () => {
    const { passesRobotCheck } = await load()
    expect(await passesRobotCheck(TOKEN, VISITOR)).toBe(true)
    expect(asked).toHaveLength(1)
    const [{ url, method, fields } = {} as Asked] = asked
    expect([url, method]).toEqual([CHECK, 'POST'])
    expect(fields).toMatchObject({ secret: KEYS.TURNSTILE_SECRET_KEY, response: TOKEN })
    // Left out, or the visitor's own.
    expect([undefined, VISITOR]).toContain(fields.remoteip)
  })

  it('names no visitor when none is known', async () => {
    const { passesRobotCheck } = await load()
    expect(await passesRobotCheck(TOKEN, NOBODY)).toBe(true)
    expect(asked[0]?.fields).not.toHaveProperty('remoteip')
  })

  it.each([
    ['a robot', { success: false, 'error-codes': ['invalid-input-response'] }],
    [
      'a token that was used or is older than five minutes',
      { success: false, 'error-codes': ['timeout-or-duplicate'] },
    ],
    ['a secret key that is wrong', { success: false, 'error-codes': ['invalid-input-secret'] }],
    ['something else than yes', { success: 'true' }],
    ['nothing about it', {}],
    ['no object', null],
  ])('does not pass when Cloudflare says: %s', async (_, answer) => {
    cloudflare = () => Response.json(answer)
    const { passesRobotCheck } = await load()
    expect(await passesRobotCheck(TOKEN, VISITOR)).toBe(false)
    // A token works once, so asking again cannot help.
    expect(asked).toHaveLength(1)
  })

  it.each([
    ['none, as without scripts', undefined],
    ['null', null],
    ['empty', ''],
    ['only spaces', '   '],
    ['a file', new File(['x'], 'token.txt')],
    ['a list', [TOKEN]],
    ['longer than any token of Cloudflare', 'x'.repeat(2049)],
  ])('does not ask when the token is %s', async (_, token) => {
    const { passesRobotCheck } = await load()
    expect(await passesRobotCheck(token, VISITOR)).toBe(false)
    expect(asked).toEqual([])
  })

  it('takes the longest token that Cloudflare makes', async () => {
    const { passesRobotCheck } = await load()
    expect(await passesRobotCheck('x'.repeat(2048), VISITOR)).toBe(true)
  })

  it.each([
    ['cannot be reached', unreachable],
    ['answers with a fault', () => Response.json(passed, { status: 500 })],
    [
      'answers with a page',
      () => new Response('<html></html>', { headers: { 'content-type': 'text/html' } }),
    ],
  ])('does not pass and does not throw when Cloudflare %s', async (_, answer) => {
    cloudflare = answer as typeof cloudflare
    const { passesRobotCheck } = await load()
    expect(await passesRobotCheck(TOKEN, VISITOR)).toBe(false)
  })

  it('gives up after five seconds at the latest when Cloudflare hangs', async () => {
    const limits = fastLimits()
    cloudflare = frozen as unknown as typeof cloudflare
    const { passesRobotCheck } = await load()
    expect(await passesRobotCheck(TOKEN, VISITOR)).toBe(false)
    expect(limits).not.toHaveLength(0)
    expect(Math.max(...limits)).toBeLessThanOrEqual(5000)
  })

  it('logs neither the token, the key nor the visitor', async () => {
    const token = `token-${randomUUID()}`
    const { passesRobotCheck } = await load()
    for (const answer of [
      unreachable,
      () => new Response(`no: ${token}`, { status: 500 }),
      () => Response.json({ success: false, 'error-codes': [`invalid ${token}`] }),
    ]) {
      cloudflare = answer as typeof cloudflare
      expect(await passesRobotCheck(token, VISITOR)).toBe(false)
    }
    const words = inspect(logged, { depth: null })
    for (const secret of [token, KEYS.TURNSTILE_SECRET_KEY, VISITOR]) expect(words).not.toContain(secret)
  })

  it('passes nobody and asks nobody without keys, so the stricter limits count', async () => {
    stubEnvironment()
    const { passesRobotCheck } = await load()
    expect(await passesRobotCheck(TOKEN, VISITOR)).toBe(false)
    expect(asked).toEqual([])
  })
})

describe('needsRobotCheck', () => {
  /** Nothing is known about this visitor, whichever way it is asked. */
  const quietVisitor = () => {
    service.on('GET sign_in_events', () => Response.json([], { headers: { 'content-range': '*/0' } }))
    service.on('HEAD sign_in_events', () => new Response(null, { headers: { 'content-range': '*/0' } }))
  }

  it.each([
    [0, false],
    [49, false],
    [50, true],
    [85, true],
  ])('with %i emails asked for today and a visitor who did nothing: %s', async (emails, needed) => {
    quietVisitor()
    service.on('POST rpc/email_requests_today', emails)
    const { needsRobotCheck } = await load()
    expect(await needsRobotCheck(VISITOR)).toBe(needed)
    // Showing the check is ours to decide; Cloudflare hears of a visitor only with a token.
    expect(asked).toEqual([])
  })

  it('is never needed without keys, and asks nothing', async () => {
    stubEnvironment()
    const { needsRobotCheck } = await load()
    expect(await needsRobotCheck(VISITOR)).toBe(false)
    expect(service.calls).toEqual([])
  })

  it('does not throw when the database does not answer, so the page still shows its other ways', async () => {
    for (const what of ['GET sign_in_events', 'HEAD sign_in_events', 'POST rpc/email_requests_today']) {
      service.on(what, unreachable)
    }
    const { needsRobotCheck } = await load()
    expect(typeof (await needsRobotCheck(VISITOR))).toBe('boolean')
  })
})

describe('for a page and its action', () => {
  it('takes the visitor from the request and the token from the form', async () => {
    const { passedRobotCheck, showsRobotCheck } = await load()
    const form = new FormData()
    expect(await passedRobotCheck(form)).toBe(false)
    expect(asked).toEqual([])
    form.set('cf-turnstile-response', TOKEN)
    expect(await passedRobotCheck(form)).toBe(true)
    expect(asked[0]?.fields).toMatchObject({ response: TOKEN, remoteip: VISITOR })
    await showsRobotCheck()
    const counted = service.calls.filter(({ what }) => what === 'GET sign_in_events')
    expect(counted.map(({ url }) => url.searchParams.get('ip'))).toEqual([`eq.${VISITOR}`, `eq.${VISITOR}`])
  })
})
