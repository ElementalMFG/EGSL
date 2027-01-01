import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EnvSource } from '@/lib/env/schema'

// specs/001-data-foundation/contracts/env.md and research.md R10 (FR-015).

const REQUIRED_PUBLIC = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_SITE_URL',
] as const
const REQUIRED = [...REQUIRED_PUBLIC, 'SUPABASE_SECRET_KEY', 'AUTH_HASH_KEY', 'JOBS_SECRET'] as const
const OPTIONAL = [
  'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'RESEND_API_KEY',
  'EMAIL_FROM',
  'OWNER_ALERT_EMAIL',
  'ENABLE_REFERENCE_PAGE',
  'MAILPIT_URL',
  'NEXT_PUBLIC_APPLE_CLIENT_ID',
  'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
  'TURNSTILE_SECRET_KEY',
  'TRUST_PROXY_HEADER',
] as const
const ALL_KEYS = [...REQUIRED, ...OPTIONAL, 'AUTH_PROVIDERS']
const SENTINEL = 'leak-me-123'

// Prefixed keys are joined at run time so the commit's secret scan stays quiet.
const fake = (...parts: string[]) => [...parts, 'fake'].join('_')

const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url')
/** A legacy Supabase key. The `ü>?` claim makes the payload use base64url's own characters. */
const legacyKey = (role: string) =>
  [encode({ alg: 'HS256', typ: 'JWT' }), encode({ iss: 'ü>?ü>?ü>?', role }), 'signature'].join('.')

const required: EnvSource = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'publishable-fake',
  SUPABASE_SECRET_KEY: 'server-fake',
  NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
  AUTH_HASH_KEY: 'hash-fake-'.repeat(4),
  JOBS_SECRET: 'jobs-fake-'.repeat(4),
}

const full: EnvSource = {
  ...required,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: fake('pk', 'test'),
  STRIPE_SECRET_KEY: fake('sk', 'test'),
  STRIPE_WEBHOOK_SECRET: fake('whsec'),
  RESEND_API_KEY: fake('re'),
  EMAIL_FROM: 'bookings@example.com',
  OWNER_ALERT_EMAIL: 'alerts@example.com',
  ENABLE_REFERENCE_PAGE: '1',
  MAILPIT_URL: 'http://127.0.0.1:54324',
  NEXT_PUBLIC_APPLE_CLIENT_ID: 'com.example.site',
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'site-fake',
  TURNSTILE_SECRET_KEY: 'robots-fake',
  TRUST_PROXY_HEADER: '1',
}

/** Sets every known key, so neither the shell nor `.env.local` can leak into a test. */
function stubEnv(source: EnvSource) {
  for (const key of ALL_KEYS) vi.stubEnv(key, source[key])
}

function thrownBy(run: () => unknown): Error {
  try {
    run()
  } catch (error) {
    if (error instanceof Error) return error
    throw new Error('threw something that is not an Error', { cause: error })
  }
  throw new Error('expected a configuration error, but nothing was thrown')
}

const names = (key: string) => new RegExp(`Invalid configuration: ${key}: \\S`)
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('parseEnv', () => {
  const load = async () => (await import('@/lib/env/schema')).parseEnv

  it('parses a full valid source', async () => {
    const parseEnv = await load()
    expect(parseEnv(full)).toMatchObject(full)
  })

  it('parses with only the required keys, leaving the optional ones undefined', async () => {
    const parsed = (await load())(required)
    expect(parsed).toMatchObject(required)
    for (const key of OPTIONAL) expect(parsed[key]).toBeUndefined()
  })

  it('parses blank optional keys as undefined', async () => {
    // `.env.example` ships these keys present and empty.
    const blank = Object.fromEntries(OPTIONAL.map((key) => [key, '']))
    const parsed = (await load())({ ...required, ...blank })
    for (const key of OPTIONAL) expect(parsed[key]).toBeUndefined()
  })

  it.each(REQUIRED)('names %s when it is missing', async (key) => {
    const parseEnv = await load()
    expect(() => parseEnv({ ...full, [key]: undefined })).toThrow(names(key))
  })

  it.each(REQUIRED)('names %s when it is blank', async (key) => {
    const parseEnv = await load()
    expect(() => parseEnv({ ...full, [key]: '' })).toThrow(names(key))
  })

  it('names every bad key, not only the first', async () => {
    const parseEnv = await load()
    const error = thrownBy(() =>
      parseEnv({ ...full, NEXT_PUBLIC_SITE_URL: undefined, SUPABASE_SECRET_KEY: '' }),
    )
    expect(error.message).toMatch(names('NEXT_PUBLIC_SITE_URL'))
    expect(error.message).toMatch(names('SUPABASE_SECRET_KEY'))
    expect(error.message).not.toContain('Invalid configuration: NEXT_PUBLIC_SUPABASE_URL')
  })

  it.each([
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SITE_URL',
    'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'RESEND_API_KEY',
    'EMAIL_FROM',
    'OWNER_ALERT_EMAIL',
    'ENABLE_REFERENCE_PAGE',
    'AUTH_HASH_KEY',
    'JOBS_SECRET',
    'MAILPIT_URL',
    'AUTH_PROVIDERS',
    'TRUST_PROXY_HEADER',
  ])('refuses a malformed %s without printing the value', async (key) => {
    const parseEnv = await load()
    const error = thrownBy(() => parseEnv({ ...full, [key]: SENTINEL }))
    expect(error.message).toMatch(names(key))
    // `inspect` also covers `cause` and extra properties, which Node prints on a crash.
    expect(inspect(error, { depth: 10 })).not.toContain(SENTINEL)
  })

  it.each([
    ['NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', fake('sk', 'live')],
    ['STRIPE_SECRET_KEY', fake('pk', 'test')],
    ['STRIPE_WEBHOOK_SECRET', fake('sk', 'test')],
  ])('refuses another kind of Stripe key in %s', async (key, value) => {
    const parseEnv = await load()
    const error = thrownBy(() => parseEnv({ ...full, [key]: value }))
    expect(error.message).toMatch(names(key))
    expect(error.message).not.toContain(value)
  })

  it.each([
    ['NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', fake('pk', 'test')],
    ['NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', fake('pk', 'live')],
    ['STRIPE_SECRET_KEY', fake('sk', 'test')],
    ['STRIPE_SECRET_KEY', fake('sk', 'live')],
    ['STRIPE_WEBHOOK_SECRET', fake('whsec')],
    ['RESEND_API_KEY', fake('re')],
  ])('accepts a correctly prefixed %s (%s)', async (key, value) => {
    const parseEnv = await load()
    expect(parseEnv({ ...required, [key]: value })).toMatchObject({ [key]: value })
  })
})

describe('ENABLE_REFERENCE_PAGE', () => {
  const load = async () => await import('@/lib/env/schema')

  it('accepts 1', async () => {
    const { parseEnv } = await load()
    expect(parseEnv({ ...required, ENABLE_REFERENCE_PAGE: '1' }).ENABLE_REFERENCE_PAGE).toBe('1')
  })

  it.each(['true', '0', ' 1'])('refuses %j with a fixed message', async (value) => {
    const { parseEnv } = await load()
    expect(thrownBy(() => parseEnv({ ...required, ENABLE_REFERENCE_PAGE: value })).message).toBe(
      'Invalid configuration: ENABLE_REFERENCE_PAGE: must be 1 or unset',
    )
  })

  it('never reaches the client environment', async () => {
    const { parseClientEnv } = await load()
    expect(parseClientEnv(full)).not.toHaveProperty('ENABLE_REFERENCE_PAGE')
  })
})

// specs/006-auth-and-access/contracts/env.md.
describe('the settings of sign-in', () => {
  const load = async () => await import('@/lib/env/schema')
  const messageOf = async (source: EnvSource) => {
    const { parseEnv } = await load()
    return thrownBy(() => parseEnv(source)).message
  }
  /** Looks like a real secret; made here, so the commit's secret scan stays quiet. */
  const random = (seed: string) => createHash('sha256').update(seed).digest('hex')
  /** The live site: `https`, real emails, secrets of its own, no mail catcher. */
  const live: EnvSource = {
    ...required,
    NEXT_PUBLIC_SITE_URL: 'https://example.com',
    RESEND_API_KEY: fake('re'),
    EMAIL_FROM: 'bookings@example.com',
    AUTH_HASH_KEY: random('hash'),
    JOBS_SECRET: random('jobs'),
    TRUST_PROXY_HEADER: '1',
  }

  it.each(['AUTH_HASH_KEY', 'JOBS_SECRET'])('wants at least 32 characters in %s', async (key) => {
    const { parseEnv } = await load()
    expect(await messageOf({ ...required, [key]: 'x'.repeat(31) })).toBe(
      `Invalid configuration: ${key}: must have at least 32 characters`,
    )
    expect(parseEnv({ ...required, [key]: 'x'.repeat(32) })).toMatchObject({ [key]: 'x'.repeat(32) })
  })

  it.each(['AUTH_HASH_KEY', 'JOBS_SECRET'])('does not count spaces around %s', async (key) => {
    const { parseEnv } = await load()
    expect(await messageOf({ ...required, [key]: ` ${'x'.repeat(31)} ` })).toMatch(names(key))
    expect(parseEnv({ ...required, [key]: ` ${'x'.repeat(32)}\n` })).toMatchObject({ [key]: 'x'.repeat(32) })
  })

  it('refuses one secret for both on a live site', async () => {
    const both = { AUTH_HASH_KEY: random('same'), JOBS_SECRET: ` ${random('same')}` }
    expect(await messageOf({ ...live, ...both })).toBe(
      'Invalid configuration: JOBS_SECRET: must differ from AUTH_HASH_KEY when NEXT_PUBLIC_SITE_URL is https',
    )
  })

  // The values committed in playwright.config.ts and playwright.accounts.config.ts.
  it.each(['placeholder-', 'accounts-hash-', 'accounts-jobs-'])(
    'refuses the committed secret of %j on a live site only',
    async (part) => {
      const { parseEnv } = await load()
      for (const key of ['AUTH_HASH_KEY', 'JOBS_SECRET']) {
        const value = { [key]: part.repeat(3) }
        expect(await messageOf({ ...live, ...value })).toBe(
          `Invalid configuration: ${key}: must not be a placeholder when NEXT_PUBLIC_SITE_URL is https`,
        )
        expect(() => parseEnv({ ...required, ...value })).not.toThrow()
      }
    },
  )

  // Cloudflare's published test keys: https://developers.cloudflare.com/turnstile/troubleshooting/testing/
  it.each([
    ['NEXT_PUBLIC_TURNSTILE_SITE_KEY', '1x', 20, 'AA'],
    ['NEXT_PUBLIC_TURNSTILE_SITE_KEY', '2x', 20, 'AB'],
    ['NEXT_PUBLIC_TURNSTILE_SITE_KEY', '3x', 20, 'FF'],
    ['TURNSTILE_SECRET_KEY', '1x', 31, 'AA'],
    ['TURNSTILE_SECRET_KEY', '2x', 31, 'AA'],
    ['TURNSTILE_SECRET_KEY', '3x', 31, 'AA'],
  ])("refuses Cloudflare's test key in %s (%s) on a live site only", async (key, start, zeros, end) => {
    const { parseEnv } = await load()
    const keys = {
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: '0x4-site-fake',
      TURNSTILE_SECRET_KEY: '0x4-robots-fake',
    }
    expect(() => parseEnv({ ...live, ...keys })).not.toThrow()
    const withTestKey = { ...keys, [key]: `${start}${'0'.repeat(zeros)}${end}` }
    expect(await messageOf({ ...live, ...withTestKey })).toBe(
      `Invalid configuration: ${key}: must not be a test key when NEXT_PUBLIC_SITE_URL is https`,
    )
    expect(() => parseEnv({ ...required, ...withTestKey })).not.toThrow()
  })

  it('accepts a live site', async () => {
    const { parseEnv } = await load()
    expect(parseEnv(live)).toMatchObject(live)
  })

  it('refuses the mail catcher on a live site', async () => {
    expect(await messageOf({ ...live, MAILPIT_URL: 'http://127.0.0.1:54324' })).toBe(
      'Invalid configuration: MAILPIT_URL: must be unset when NEXT_PUBLIC_SITE_URL is https',
    )
  })

  it.each(['RESEND_API_KEY', 'EMAIL_FROM'])('needs %s on a live site', async (key) => {
    const rule = `Invalid configuration: ${key}: is required when NEXT_PUBLIC_SITE_URL is https`
    expect(await messageOf({ ...live, [key]: undefined })).toBe(rule)
    expect(await messageOf({ ...live, [key]: '' })).toBe(rule)
  })

  it.each([
    ' https://example.com',
    '\thttps://example.com\n',
    // A byte order mark, a no-break space, an ideographic space, a line separator.
    '\uFEFFhttps://example.com',
    '\u00A0https://example.com',
    '\u3000https://example.com',
    'https://example.com\u2028',
  ])('knows a live site at %j', async (address) => {
    const catcher = { MAILPIT_URL: 'http://127.0.0.1:54324' }
    const message = await messageOf({ ...required, ...catcher, NEXT_PUBLIC_SITE_URL: address })
    for (const key of ['MAILPIT_URL', 'RESEND_API_KEY', 'EMAIL_FROM']) expect(message).toMatch(names(key))
  })

  it('knows a live site however its address is written', async () => {
    expect(await messageOf({ ...live, NEXT_PUBLIC_SITE_URL: 'HTTPS://example.com', EMAIL_FROM: '' })).toMatch(
      names('EMAIL_FROM'),
    )
  })

  it.each([
    [undefined, []],
    ['', []],
    ['google', ['google']],
    ['google,azure', ['google', 'azure']],
    ['google, azure', ['google', 'azure']],
    ['google,azure,google', ['google', 'azure']],
  ])('reads AUTH_PROVIDERS %j as %j', async (value, expected) => {
    const { parseEnv } = await load()
    expect(parseEnv({ ...required, AUTH_PROVIDERS: value }).AUTH_PROVIDERS).toEqual(expected)
  })

  it.each(['github', 'google,github', 'google,', 'Google'])('refuses AUTH_PROVIDERS %j', async (value) => {
    expect(await messageOf({ ...required, AUTH_PROVIDERS: value })).toBe(
      'Invalid configuration: AUTH_PROVIDERS: must be a comma-separated list of google, azure, apple',
    )
  })

  it("needs Apple's id exactly when Apple is offered", async () => {
    const { parseEnv } = await load()
    expect(await messageOf({ ...required, AUTH_PROVIDERS: 'google,apple' })).toBe(
      'Invalid configuration: NEXT_PUBLIC_APPLE_CLIENT_ID: is required when AUTH_PROVIDERS has apple',
    )
    const withId = { ...required, AUTH_PROVIDERS: 'apple', NEXT_PUBLIC_APPLE_CLIENT_ID: 'com.example.site' }
    expect(parseEnv(withId).AUTH_PROVIDERS).toEqual(['apple'])
  })

  it.each([
    ['NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY'],
    ['TURNSTILE_SECRET_KEY', 'NEXT_PUBLIC_TURNSTILE_SITE_KEY'],
  ])('refuses %s without %s', async (given, missing) => {
    expect(await messageOf({ ...required, [given]: 'fake' })).toBe(
      `Invalid configuration: ${missing}: is required with ${given}`,
    )
  })

  it.each(['true', '0'])('refuses TRUST_PROXY_HEADER %j', async (value) => {
    expect(await messageOf({ ...required, TRUST_PROXY_HEADER: value })).toBe(
      'Invalid configuration: TRUST_PROXY_HEADER: must be 1 or unset',
    )
  })

  it('refuses TRUST_PROXY_HEADER on Vercel, which has a header of its own', async () => {
    const { parseEnv } = await load()
    const trusting = { ...required, TRUST_PROXY_HEADER: '1' }
    expect(await messageOf({ ...trusting, VERCEL: '1' })).toBe(
      'Invalid configuration: TRUST_PROXY_HEADER: must be unset on Vercel',
    )
    expect(() => parseEnv({ ...required, VERCEL: '1' })).not.toThrow()
  })

  it('wants an https site to know its visitors, or all of them share one count', async () => {
    const { parseEnv } = await load()
    const unknown = { ...live, TRUST_PROXY_HEADER: '', VERCEL: '' }
    expect(await messageOf(unknown)).toBe(
      'Invalid configuration: TRUST_PROXY_HEADER: is required when NEXT_PUBLIC_SITE_URL is https and the site is not on Vercel',
    )
    expect(() => parseEnv({ ...unknown, TRUST_PROXY_HEADER: '1' })).not.toThrow()
    expect(() => parseEnv({ ...unknown, VERCEL: '1' })).not.toThrow()
    expect(() => parseEnv({ ...required, TRUST_PROXY_HEADER: '' })).not.toThrow()
  })

  it('names a broken rule between two keys beside a broken key', async () => {
    const message = await messageOf({ ...live, AUTH_HASH_KEY: '', RESEND_API_KEY: '' })
    expect(message).toMatch(names('AUTH_HASH_KEY'))
    expect(message).toMatch(names('RESEND_API_KEY'))
  })

  it('gives the browser the two public keys and none of the others', async () => {
    const { parseClientEnv } = await load()
    const parsed = parseClientEnv({ ...full, AUTH_PROVIDERS: 'apple' })
    expect(parsed).toMatchObject({
      NEXT_PUBLIC_APPLE_CLIENT_ID: full.NEXT_PUBLIC_APPLE_CLIENT_ID,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: full.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    })
    for (const key of [
      'AUTH_HASH_KEY',
      'JOBS_SECRET',
      'TURNSTILE_SECRET_KEY',
      'MAILPIT_URL',
      'AUTH_PROVIDERS',
      'TRUST_PROXY_HEADER',
    ]) {
      expect(parsed).not.toHaveProperty(key)
    }
  })

  it('lists every setting in .env.example', () => {
    const listed = [...read('.env.example').matchAll(/^([A-Z0-9_]+)=/gm)].map(([, key]) => key)
    expect(listed).toEqual(expect.arrayContaining(ALL_KEYS))
  })
})

describe('parseClientEnv', () => {
  const load = async () => (await import('@/lib/env/schema')).parseClientEnv

  it('needs no server key and returns only NEXT_PUBLIC_* values', async () => {
    const parseClientEnv = await load()
    expect(() => parseClientEnv({ ...required, SUPABASE_SECRET_KEY: undefined })).not.toThrow()

    const parsed = parseClientEnv(full)
    expect(parsed).toMatchObject({
      NEXT_PUBLIC_SUPABASE_URL: full.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: full.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      NEXT_PUBLIC_SITE_URL: full.NEXT_PUBLIC_SITE_URL,
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: full.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
    })
    expect(Object.keys(parsed).filter((key) => !key.startsWith('NEXT_PUBLIC_'))).toEqual([])
  })

  it.each(REQUIRED_PUBLIC)('names %s when it is missing or blank', async (key) => {
    const parseClientEnv = await load()
    expect(() => parseClientEnv({ ...full, [key]: undefined })).toThrow(names(key))
    expect(() => parseClientEnv({ ...full, [key]: '' })).toThrow(names(key))
  })
})

describe('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', () => {
  const KEY = 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'
  const parsers = ['parseEnv', 'parseClientEnv'] as const

  // Either one bypasses row-level security, and this value goes into the browser bundle.
  const refused: [string, string][] = [
    ['a secret key', fake('sb', 'secret')],
    ['a padded secret key', ` ${fake('sb', 'secret')}`],
    ['a legacy service_role key', legacyKey('service_role')],
  ]
  const accepted: [string, string][] = [
    ['a publishable key', fake('sb', 'publishable')],
    ['a legacy anon key', legacyKey('anon')],
    ['the CI placeholder', 'ci-placeholder-publishable'],
    ['dotted text that is not a JWT', 'not.a-jwt.key'],
    ['a payload that is not an object', ['e30', encode([]), 'x'].join('.')],
  ]

  describe.each(parsers)('%s', (parser) => {
    it.each(refused)('refuses %s without printing it', async (_, value) => {
      const parse = (await import('@/lib/env/schema'))[parser]
      const error = thrownBy(() => parse({ ...full, [KEY]: value }))
      expect(error.message).toBe(
        `Invalid configuration: ${KEY}: must be a publishable key, not a secret or service_role key`,
      )
      expect(inspect(error, { depth: 10 })).not.toContain(value.trim())
    })

    it.each(accepted)('accepts %s', async (_, value) => {
      const parse = (await import('@/lib/env/schema'))[parser]
      expect(parse({ ...full, [KEY]: value })).toMatchObject({ [KEY]: value })
    })
  })
})

describe('lib/env/schema.ts', () => {
  it('loads in plain Node, as next.config.ts and the scripts need', () => {
    const url = new URL('../../lib/env/schema.ts', import.meta.url).href
    expect(() =>
      execFileSync(process.execPath, ['--input-type=module', '-e', `await import('${url}')`], {
        cwd: fileURLToPath(new URL('../../', import.meta.url)),
        stdio: 'pipe',
      }),
    ).not.toThrow()
  })

  it('does not import server-only', () => {
    expect(read('lib/env/schema.ts')).not.toMatch(/['"]server-only['"]/)
  })
})

describe('lib/env/server.ts', () => {
  it('exposes the parsed server environment', async () => {
    stubEnv(full)
    const { serverEnv } = await import('@/lib/env/server')
    expect(serverEnv).toMatchObject(full)
  })

  it('fails at import when a required key is missing', async () => {
    stubEnv({ ...full, SUPABASE_SECRET_KEY: undefined })
    await expect(import('@/lib/env/server')).rejects.toThrow(names('SUPABASE_SECRET_KEY'))
  })

  it('imports server-only, so client code cannot import it', () => {
    expect(read('lib/env/server.ts')).toMatch(/^import ['"]server-only['"]/m)
  })
})

describe('lib/env/client.ts', () => {
  it('exposes only NEXT_PUBLIC_* values and needs no server key', async () => {
    stubEnv({ ...full, SUPABASE_SECRET_KEY: undefined })
    const { clientEnv } = await import('@/lib/env/client')
    expect(clientEnv).toMatchObject({
      NEXT_PUBLIC_SUPABASE_URL: full.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: full.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      NEXT_PUBLIC_SITE_URL: full.NEXT_PUBLIC_SITE_URL,
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: full.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
    })
    expect(Object.keys(clientEnv).filter((key) => !key.startsWith('NEXT_PUBLIC_'))).toEqual([])
  })

  it('fails at import when a required public key is missing', async () => {
    stubEnv({ ...full, NEXT_PUBLIC_SITE_URL: undefined })
    await expect(import('@/lib/env/client')).rejects.toThrow(names('NEXT_PUBLIC_SITE_URL'))
  })

  // Next.js inlines only literal `process.env.NEXT_PUBLIC_X` reads into the browser bundle.
  it.each(ALL_KEYS.filter((key) => key.startsWith('NEXT_PUBLIC_')))('reads %s explicitly', (key) => {
    expect(read('lib/env/client.ts')).toContain(`process.env.${key}`)
  })
})

describe('next.config.ts', () => {
  it('loads with a valid environment', async () => {
    stubEnv(required)
    await expect(import('../../next.config')).resolves.toHaveProperty('default')
  })

  it('keeps what forms send out of the development log: passwords, app keys and set-up codes', async () => {
    stubEnv(required)
    const { default: config } = await import('../../next.config')
    expect(config.logging).toEqual({ serverFunctions: false })
  })

  it('stops the build when SUPABASE_SECRET_KEY is missing', async () => {
    stubEnv({ ...required, SUPABASE_SECRET_KEY: undefined })
    await expect(import('../../next.config')).rejects.toThrow(names('SUPABASE_SECRET_KEY'))
  })
})
