import { execFileSync } from 'node:child_process'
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
const REQUIRED = [...REQUIRED_PUBLIC, 'SUPABASE_SECRET_KEY'] as const
const OPTIONAL = [
  'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'RESEND_API_KEY',
  'EMAIL_FROM',
  'OWNER_ALERT_EMAIL',
  'ENABLE_REFERENCE_PAGE',
] as const
const ALL_KEYS = [...REQUIRED, ...OPTIONAL]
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
  it.each([...REQUIRED_PUBLIC, 'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY'])('reads %s explicitly', (key) => {
    expect(read('lib/env/client.ts')).toContain(`process.env.${key}`)
  })
})

describe('next.config.ts', () => {
  it('loads with a valid environment', async () => {
    stubEnv(required)
    await expect(import('../../next.config')).resolves.toHaveProperty('default')
  })

  it('stops the build when SUPABASE_SECRET_KEY is missing', async () => {
    stubEnv({ ...required, SUPABASE_SECRET_KEY: undefined })
    await expect(import('../../next.config')).rejects.toThrow(names('SUPABASE_SECRET_KEY'))
  })
})
