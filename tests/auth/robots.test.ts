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
  /** Whether Cloudflare vouches for the token of this form. */
  passedRobotCheck(form: FormData): Promise<boolean>
  /** Whether the full limits of emails count: the check was not due, or it was passed. */
  robotCheckSettled(form: FormData): Promise<boolean>
  /** Whether the forms show the check to this visitor. */
  showsRobotCheck(): Promise<boolean>
}
const visitor = vi.hoisted(() => ({ ip: '' }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-forwarded-for': visitor.ip }) }))
/** What a form with this token brings. */
const sent = (token?: string | File) => {
  const form = new FormData()
  if (token !== undefined) form.set('cf-turnstile-response', token)
  return form
}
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
  visitor.ip = VISITOR
  asked = []
  logged = []
  service = fakeService()
  cloudflare = () => Response.json(passed)
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input)
      if (new URL(url).hostname !== new URL(CHECK).hostname) return service.fetch(input, init)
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

describe('passedRobotCheck', () => {
  it('asks Cloudflare once, with the secret key and the token of the form', async () => {
    const { passedRobotCheck } = await load()
    expect(await passedRobotCheck(sent(TOKEN))).toBe(true)
    expect(asked).toHaveLength(1)
    const [{ url, method, fields } = {} as Asked] = asked
    expect([url, method]).toEqual([CHECK, 'POST'])
    expect(fields).toMatchObject({ secret: KEYS.TURNSTILE_SECRET_KEY, response: TOKEN })
    // Left out, or the visitor's own.
    expect([undefined, VISITOR]).toContain(fields.remoteip)
  })

  it('names no visitor when none is known', async () => {
    const { passedRobotCheck } = await load()
    visitor.ip = NOBODY
    expect(await passedRobotCheck(sent(TOKEN))).toBe(true)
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
    const { passedRobotCheck } = await load()
    expect(await passedRobotCheck(sent(TOKEN))).toBe(false)
    // A token works once, so asking again cannot help.
    expect(asked).toHaveLength(1)
  })

  it.each([
    ['none, as without scripts', undefined],
    ['empty', ''],
    ['only spaces', '   '],
    ['a file', new File(['x'], 'token.txt')],
    ['longer than any token of Cloudflare', 'x'.repeat(2049)],
  ])('does not ask when the token is %s', async (_, token) => {
    const { passedRobotCheck } = await load()
    expect(await passedRobotCheck(sent(token))).toBe(false)
    expect(asked).toEqual([])
  })

  it('takes the longest token that Cloudflare makes', async () => {
    const { passedRobotCheck } = await load()
    expect(await passedRobotCheck(sent('x'.repeat(2048)))).toBe(true)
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
    const { passedRobotCheck } = await load()
    expect(await passedRobotCheck(sent(TOKEN))).toBe(false)
  })

  it('gives up after five seconds at the latest when Cloudflare hangs', async () => {
    const limits = fastLimits()
    cloudflare = frozen as unknown as typeof cloudflare
    const { passedRobotCheck } = await load()
    expect(await passedRobotCheck(sent(TOKEN))).toBe(false)
    expect(limits).not.toHaveLength(0)
    expect(Math.max(...limits)).toBeLessThanOrEqual(5000)
  })

  it('logs neither the token, the key nor the visitor', async () => {
    const token = `token-${randomUUID()}`
    const { passedRobotCheck } = await load()
    for (const answer of [
      unreachable,
      () => new Response(`no: ${token}`, { status: 500 }),
      () => Response.json({ success: false, 'error-codes': [`invalid ${token}`] }),
    ]) {
      cloudflare = answer as typeof cloudflare
      expect(await passedRobotCheck(sent(token))).toBe(false)
    }
    const words = inspect(logged, { depth: null })
    for (const secret of [token, KEYS.TURNSTILE_SECRET_KEY, VISITOR]) expect(words).not.toContain(secret)
  })

  it('passes nobody and asks nobody without keys, so the stricter limits count', async () => {
    stubEnvironment()
    const { passedRobotCheck } = await load()
    expect(await passedRobotCheck(sent(TOKEN))).toBe(false)
    expect(asked).toEqual([])
  })
})

describe('robotCheckSettled', () => {
  const events = (count: number) =>
    service.on('GET sign_in_events', () => Response.json(Array.from({ length: count }, (_, id) => ({ id }))))
  const emailsToday = (answer: number) => service.on('POST rpc/email_requests_today', answer)
  const quiet = () => {
    events(0)
    emailsToday(0)
  }

  it.each<[string, () => void, { noToken: boolean; refused: boolean; passed: boolean }]>([
    // Nobody was shown a check, so a missing token says nothing.
    ['not due', quiet, { noToken: true, refused: true, passed: true }],
    [
      'due for this visitor',
      () => {
        quiet()
        events(3)
      },
      { noToken: false, refused: false, passed: true },
    ],
    [
      'due for everybody',
      () => {
        quiet()
        emailsToday(50)
      },
      { noToken: false, refused: false, passed: true },
    ],
    [
      'unknown, as the tries cannot be counted',
      () => {
        quiet()
        service.on('GET sign_in_events', unreachable)
      },
      { noToken: false, refused: false, passed: true },
    ],
    [
      'unknown, as the emails of the day cannot be counted',
      () => {
        quiet()
        service.on('POST rpc/email_requests_today', unreachable)
      },
      { noToken: false, refused: false, passed: true },
    ],
  ])('when the check is %s', async (_, given, settled) => {
    given()
    const { robotCheckSettled } = await load()
    expect(await robotCheckSettled(sent())).toBe(settled.noToken)
    expect(await robotCheckSettled(sent(TOKEN))).toBe(settled.passed)
    cloudflare = () => Response.json({ success: false, 'error-codes': ['invalid-input-response'] })
    expect(await robotCheckSettled(sent(TOKEN))).toBe(settled.refused)
  })

  it('is no for everybody without keys: nobody can be checked (research R8)', async () => {
    stubEnvironment()
    quiet()
    const { robotCheckSettled } = await load()
    expect(await robotCheckSettled(sent())).toBe(false)
  })
})

describe('showsRobotCheck', () => {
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
    const { showsRobotCheck } = await load()
    expect(await showsRobotCheck()).toBe(needed)
    // Showing the check is ours to decide; Cloudflare hears of a visitor only with a token.
    expect(asked).toEqual([])
  })

  it('is never needed without keys, and asks nothing', async () => {
    stubEnvironment()
    const { showsRobotCheck } = await load()
    expect(await showsRobotCheck()).toBe(false)
    expect(service.calls).toEqual([])
  })

  it('does not throw when the database does not answer, so the page still shows its other ways', async () => {
    for (const what of ['GET sign_in_events', 'HEAD sign_in_events', 'POST rpc/email_requests_today']) {
      service.on(what, unreachable)
    }
    const { showsRobotCheck } = await load()
    expect(typeof (await showsRobotCheck())).toBe('boolean')
  })

  it('counts what this visitor did', async () => {
    const { showsRobotCheck } = await load()
    await showsRobotCheck()
    const counted = service.calls.filter(({ what }) => what === 'GET sign_in_events')
    expect(counted.map(({ url }) => url.searchParams.get('ip'))).toEqual([`eq.${VISITOR}`, `eq.${VISITOR}`])
  })
})
