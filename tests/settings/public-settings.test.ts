import { readFileSync } from 'node:fs'
import { createServer, type IncomingHttpHeaders, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import * as fc from 'fast-check'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest'

// specs/002-design-system-and-shell: data-model.md PublicSettings, research.md R6 (T011, FR-005).
// The database client is real and talks to a local server that plays PostgREST. Only `next/cache` is
// mocked, because `cacheLife` works only inside Next.js.

const cacheLife = vi.hoisted(() => vi.fn<(profile: object) => void>())
vi.mock('next/cache', () => ({ cacheLife }))

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

const PUBLISHABLE = 'publishable-fake'
const SERVER_ONLY_VALUE = 'server-fake'

type Row = { key: string; value: unknown }
/** `hang` never answers, `stall` stops halfway through the body, `drop` closes the connection. */
type Reply = { status: number; body: string } | 'hang' | 'stall' | 'drop'

const ok = (rows: Row[]): Reply => ({ status: 200, body: JSON.stringify(rows) })
const down: Reply = { status: 500, body: '{"message":"the database is down"}' }

const VALID = {
  name: 'Sample name',
  tagline: 'Sample tagline',
  phone: '+1 (555) 010-0100',
  email: 'sample@example.com',
  facebook: 'https://www.facebook.com/sample',
  instagram: 'https://www.instagram.com/sample/',
}
type Field = keyof typeof VALID

const KEYS: Record<Field, string> = {
  name: 'business.name',
  tagline: 'business.tagline',
  phone: 'contact.phone',
  email: 'contact.email',
  facebook: 'social.facebook',
  instagram: 'social.instagram',
}
const FIELDS = Object.keys(KEYS) as Field[]
const validRows: Row[] = FIELDS.map((field) => ({ key: KEYS[field], value: VALID[field] }))

let replies: Reply[] = []
let requests: { route: string; headers: IncomingHttpHeaders }[] = []
/** Finishes the oldest reply that was left hanging. */
let held: ServerResponse[] = []
let logged: MockInstance<typeof console.error>

const server = createServer((request, response) => {
  requests.push({ route: `${request.method} ${request.url}`, headers: request.headers })
  // No connection is reused, so closing them all after a test cannot break the next one.
  response.setHeader('connection', 'close')
  const reply = replies.shift() ?? { status: 418, body: '{"message":"one request too many"}' }
  if (reply === 'hang') {
    held.push(response)
  } else if (reply === 'drop') {
    request.socket.destroy()
  } else if (reply === 'stall') {
    response.writeHead(200, { 'content-type': 'application/json' })
    response.write('[')
  } else {
    response.writeHead(reply.status, { 'content-type': 'application/json' }).end(reply.body)
  }
})

const load = () => import('@/lib/settings/public-settings')

/** Reads the settings from a server that gives these answers, in this order. */
async function readWith(...answers: Reply[]) {
  replies = answers
  const { readPublicSettings } = await load()
  return readPublicSettings()
}

beforeAll(() => new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve)))
afterAll(() => {
  server.close()
})

beforeEach(() => {
  vi.resetModules()
  cacheLife.mockClear()
  replies = []
  requests = []
  held = []
  logged = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`)
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', PUBLISHABLE)
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost:3000')
  vi.stubEnv('NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', undefined)
  vi.stubEnv('SUPABASE_SECRET_KEY', SERVER_ONLY_VALUE)
  vi.stubEnv('AUTH_HASH_KEY', 'hash-fake-'.repeat(4))
  vi.stubEnv('JOBS_SECRET', 'jobs-fake-'.repeat(4))
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  server.closeAllConnections()
})

describe('the confirmed name and tagline', () => {
  const facts = read('docs/rebuild/business-facts.md')
  const seed = read('supabase/seed/10-settings.sql')
  const seeded = (key: string) => seed.match(new RegExp(`'${key}', to_jsonb\\('([^']+)'::text\\)`))?.[1]

  it('are the ones in business-facts.md and in the seed', async () => {
    const { CONFIRMED_NAME, CONFIRMED_TAGLINE } = await load()
    expect(CONFIRMED_NAME).toBe(facts.match(/\*\*Name:\*\* (.+?) \(also/)?.[1])
    expect(CONFIRMED_NAME).toBe(seeded('business.name'))
    expect(CONFIRMED_TAGLINE).toBe(facts.match(/\*\*Tagline:\*\* "(.+?)"/)?.[1])
    expect(CONFIRMED_TAGLINE).toBe(seeded('business.tagline'))
  })

  it('come from a module that client components can import', async () => {
    const confirmed = await import('@/lib/settings/confirmed')
    const { CONFIRMED_NAME, CONFIRMED_TAGLINE } = await load()
    expect({ ...confirmed }).toEqual({ CONFIRMED_NAME, CONFIRMED_TAGLINE })
    expect(read('lib/settings/confirmed.ts')).not.toMatch(/^import /m)
  })
})

describe('parsePublicSettings', () => {
  /** What each field falls back to when its value is missing or malformed. */
  async function fallbacks() {
    const { CONFIRMED_NAME, CONFIRMED_TAGLINE } = await load()
    return {
      name: CONFIRMED_NAME,
      tagline: CONFIRMED_TAGLINE,
      phone: null,
      email: null,
      facebook: null,
      instagram: null,
    }
  }

  /** Parses the valid rows with one value replaced. */
  async function withValue(field: Field, value: unknown) {
    const { parsePublicSettings } = await load()
    return parsePublicSettings(validRows.map((row) => (row.key === KEYS[field] ? { ...row, value } : row)))
  }

  it('reads each field from its key and leaves out every other setting', async () => {
    const { parsePublicSettings } = await load()
    const rows = [...validRows, { key: 'business.mission', value: 'Sample mission' }]
    expect(parsePublicSettings(rows)).toEqual(VALID)
  })

  it.each(FIELDS)('falls back for %s alone when its row is missing', async (field) => {
    const { parsePublicSettings } = await load()
    const rows = validRows.filter((row) => row.key !== KEYS[field])
    expect(parsePublicSettings(rows)).toEqual({ ...VALID, [field]: (await fallbacks())[field] })
  })

  const accepted: [Field, string][] = [
    ['name', 'N'],
    ['name', 'N'.repeat(100)],
    ['tagline', 'T'],
    ['tagline', 'T'.repeat(200)],
    ['phone', '5550100'],
    ['phone', '555.010.0100'],
    ['phone', '+123456789012345'],
    ['facebook', 'https://facebook.com/sample'],
    ['facebook', 'https://m.facebook.com/sample'],
    ['instagram', 'https://instagram.com/s.a._mple/'],
  ]
  it.each(accepted)('accepts the %s %j', async (field, value) => {
    expect(await withValue(field, value)).toEqual({ ...VALID, [field]: value })
  })

  const refused: [Field, unknown][] = [
    ['name', ''],
    ['name', '   '],
    ['name', 'N'.repeat(101)],
    ['name', 42],
    ['name', null],
    ['tagline', ''],
    ['tagline', ' \t\n\u00a0'],
    ['tagline', 'T'.repeat(201)],
    ['tagline', ['Sample']],
    ['phone', 5551234567],
    ['phone', '555010'],
    ['phone', '5550100555010055'],
    ['phone', '555 010 0100 ext 2'],
    ['phone', '1-555-SAMPLES 555'],
    ['phone', 'TODO(owner)'],
    ['phone', '555/010/0100'],
    ['phone', '555 010 0100;ext=2'],
    ['phone', '٥٥٥٠١٠٠١٠٠'],
    ['phone', ''],
    ['email', 'sample'],
    ['email', 'sample@'],
    ['email', 'one@example.com, two@example.com'],
    ['email', 'sample@example.com?bcc=two@example.com'],
    ['email', 'TODO(owner)'],
    ['email', 42],
    ['facebook', 'http://www.facebook.com/sample'],
    ['facebook', 'javascript:alert(1)//facebook.com'],
    ['facebook', 'https://facebook.com.example.net/sample'],
    ['facebook', 'https://notfacebook.com/sample'],
    ['facebook', 'https://facebook.com@example.net/sample'],
    ['facebook', 'https://example.net/facebook.com'],
    ['facebook', 'https://www.instagram.com/sample'],
    ['facebook', 'www.facebook.com/sample'],
    ['facebook', 42],
    ['instagram', 'http://instagram.com/sample'],
    ['instagram', 'javascript:alert(1)//instagram.com'],
    ['instagram', 'https://instagram.com.example.net/sample'],
    ['instagram', 'https://notinstagram.com/sample'],
    ['instagram', 'https://instagram.com@example.net/sample'],
    ['instagram', 'https://example.net/?u=.instagram.com'],
    ['instagram', 'https://www.facebook.com/sample'],
    ['instagram', { url: 'https://instagram.com/sample' }],
  ]
  it.each(refused)('counts the %s %j as missing and keeps the other fields', async (field, value) => {
    expect(await withValue(field, value)).toEqual({ ...VALID, [field]: (await fallbacks())[field] })
  })

  it.each([null, undefined, 'rows', 42, {}, { key: 'business.name', value: 'Sample name' }, []])(
    'falls back for every field when the rows are %j',
    async (rows) => {
      const { parsePublicSettings } = await load()
      expect(parsePublicSettings(rows)).toEqual(await fallbacks())
    },
  )

  it('skips rows that are not a key with a value', async () => {
    const { parsePublicSettings } = await load()
    const broken = [null, 'business.name', 42, [], {}, { value: 'no key' }, { key: 7, value: 'x' }]
    expect(parsePublicSettings([...broken, ...validRows])).toEqual(VALID)
  })

  // The table's primary key rules a repeat out, so which value wins is not specified.
  it('takes one of the values of a repeated key and keeps the other fields', async () => {
    const { parsePublicSettings } = await load()
    const settings = parsePublicSettings([...validRows, { key: 'business.name', value: 'Second name' }])
    expect([VALID.name, 'Second name']).toContain(settings.name)
    expect({ ...settings, name: VALID.name }).toEqual(VALID)
  })

  it('never throws, and every field is valid or its fallback, whatever the rows', async () => {
    const { parsePublicSettings } = await load()
    const fallback = await fallbacks()
    const onHost = (value: string, host: string) => {
      const { protocol, hostname } = new URL(value)
      return protocol === 'https:' && (hostname === host || hostname.endsWith(`.${host}`))
    }
    const row = fc.record({
      key: fc.oneof(fc.constantFrom(...Object.values(KEYS)), fc.string()),
      value: fc.oneof(fc.anything(), fc.string(), fc.webUrl(), fc.constantFrom(...Object.values(VALID))),
    })

    await fc.assert(
      fc.property(fc.oneof(fc.anything(), fc.array(fc.oneof(row, fc.anything()))), (rows) => {
        const settings = parsePublicSettings(rows)
        expect(Object.keys(settings).toSorted()).toEqual(FIELDS.toSorted())
        const { name, tagline, phone, email, facebook, instagram } = settings
        expect(name === fallback.name || (name.length >= 1 && name.length <= 100)).toBe(true)
        expect(tagline === fallback.tagline || (tagline.length >= 1 && tagline.length <= 200)).toBe(true)
        expect(phone === null || /^[ +\-.()]*(?:[0-9][ +\-.()]*){7,15}$/.test(phone)).toBe(true)
        expect(email === null || /^[^\s@,?]+@[^\s@,?]+$/.test(email)).toBe(true)
        expect(facebook === null || onHost(facebook, 'facebook.com')).toBe(true)
        expect(instagram === null || onHost(instagram, 'instagram.com')).toBe(true)
      }),
    )
  })
})

describe('phoneHref', () => {
  const loadHref = async () => (await import('@/lib/settings/contact')).phoneHref

  it.each([
    ['+1 (555) 010-0100', 'tel:+15550100100'],
    ['(555) 010-0100', 'tel:5550100100'],
    ['555.010.0100', 'tel:5550100100'],
  ])('turns %j into %s', async (phone, href) => {
    expect((await loadHref())(phone)).toBe(href)
  })

  it('returns only tel:, an optional + and digits, whatever the text', async () => {
    const phoneHref = await loadHref()
    const text = fc.oneof(
      fc.string({ unit: 'binary' }),
      fc.string({ unit: fc.constantFrom(...'0189+-.() ') }),
    )
    await fc.assert(
      fc.property(text, (phone) => {
        expect(phoneHref(phone)).toMatch(/^tel:\+?[0-9]*$/)
      }),
    )
  })

  it('keeps every digit, in order', async () => {
    const phoneHref = await loadHref()
    await fc.assert(
      fc.property(fc.string({ unit: fc.constantFrom(...'0123456789+-.() ') }), (phone) => {
        expect(phoneHref(phone).replace(/^tel:\+?/, '')).toBe(phone.replace(/[^0-9]/g, ''))
      }),
    )
  })
})

describe('readPublicSettings', () => {
  it('returns the settings after one request', async () => {
    expect(await readWith(ok(validRows))).toEqual({ ok: true, settings: VALID })
    expect(requests.map(({ route }) => route)).toEqual(['POST /rest/v1/rpc/public_settings'])
  })

  it('counts a malformed value as missing, not as a failed read', async () => {
    const rows = validRows.map((row) => (row.key === KEYS.phone ? { ...row, value: 5551234567 } : row))
    expect(await readWith(ok(rows))).toEqual({ ok: true, settings: { ...VALID, phone: null } })
  })

  it('asks as an anonymous visitor: publishable key, no cookie, no secret key', async () => {
    await readWith(ok(validRows))
    const headers = requests[0]?.headers
    expect(headers?.apikey).toBe(PUBLISHABLE)
    expect(headers?.cookie).toBeUndefined()
    expect(JSON.stringify(headers)).not.toContain(SERVER_ONLY_VALUE)
  })

  // Outside Next.js the directive does nothing, so only the source can show it is there.
  it("is a 'use cache' function", () => {
    expect(read('lib/settings/public-settings.ts')).toMatch(/^\s*['"]use cache['"]/m)
  })

  // The same lifetime after a failure: a page built while the database is down corrects itself.
  it.each<[string, Reply[]]>([
    ['a good read', [ok(validRows)]],
    ['a failed read', [down, down]],
  ])('caches %s for at most 5 minutes', async (_case, answers) => {
    await readWith(...answers)
    expect(cacheLife.mock.calls).toEqual([[{ stale: 30, revalidate: 60, expire: 300 }]])
  })

  it('tries once more after a failure', async () => {
    expect(await readWith(down, ok(validRows))).toEqual({ ok: true, settings: VALID })
    expect(requests).toHaveLength(2)
    expect(logged).not.toHaveBeenCalled()
  })

  it.each<[string, Reply, RegExp]>([
    ['answers with an error', down, /the database is down/],
    [
      'answers with an error code',
      { status: 404, body: '{"code":"PGRST202","message":"gone"}' },
      /PGRST202.*gone/,
    ],
    ['closes the connection', 'drop', /fetch failed/],
    ['answers with something other than JSON', { status: 200, body: `<html>${'x'.repeat(5000)}` }, /<html>x/],
    ['answers with something other than a list', { status: 200, body: '{}' }, /not a list/],
  ])('returns { ok: false } after two tries when the database %s', async (_case, reply, cause) => {
    expect(await readWith(reply, reply)).toEqual({ ok: false })
    expect(requests).toHaveLength(2)
    expect(logged).toHaveBeenCalledTimes(1)
    const [args = []] = logged.mock.calls
    // Text only: never the error object, the headers or the key.
    expect(args.every((arg) => typeof arg === 'string')).toBe(true)
    expect(args.join(' ')).toMatch(cause)
    expect(args.join(' ')).not.toContain(PUBLISHABLE)
    // A missing code is left out, and a whole error page is cut short.
    expect(args.join(' ')).not.toContain('undefined')
    expect(args.join(' ').length).toBeLessThan(300)
  })

  describe('when the database is slow', () => {
    /** Lets real network traffic through while the fake clock stands still. */
    const settle = async () => {
      for (let turn = 0; turn < 50; turn++) await new Promise((resolve) => setImmediate(resolve))
    }
    // Not vi.waitFor, which moves the fake clock. The test's own time limit ends a wait in vain.
    const arrived = async (count: number) => {
      while (requests.length < count) await settle()
    }

    beforeEach(async () => {
      await load() // Loading the module needs the real timers.
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      // Fake timers do not reach AbortSignal.timeout, so either way of writing the limit is testable.
      vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
        const controller = new AbortController()
        setTimeout(() => controller.abort(new DOMException('timed out', 'TimeoutError')), ms)
        return controller.signal
      })
    })

    it('waits for an answer that takes just under 3 seconds', async () => {
      const result = readWith('hang')
      await arrived(1)
      await vi.advanceTimersByTimeAsync(2900)
      await settle()
      expect(requests).toHaveLength(1)
      held[0]?.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(validRows))
      expect(await result).toEqual({ ok: true, settings: VALID })
      expect(requests).toHaveLength(1)
    })

    it.each<[string, Reply]>([
      ['never answers', 'hang'],
      ['stops halfway through its answer', 'stall'],
    ])('gives up after 3 seconds and tries again when it %s', async (_case, reply) => {
      const result = readWith(reply, ok(validRows))
      await arrived(1)
      await settle()
      await vi.advanceTimersByTimeAsync(3000)
      await arrived(2)
      expect(await result).toEqual({ ok: true, settings: VALID })
    })

    it('gives the second try 3 seconds of its own, then returns { ok: false }', async () => {
      const done = vi.fn()
      const result = readWith('hang', 'hang')
      void result.then(done)
      await arrived(1)
      await vi.advanceTimersByTimeAsync(3000)
      await arrived(2)
      await vi.advanceTimersByTimeAsync(2900)
      await settle()
      expect(done).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(100)
      expect(await result).toEqual({ ok: false })
      expect(requests).toHaveLength(2)
      expect(logged).toHaveBeenCalledTimes(1)
    })
  })
})
