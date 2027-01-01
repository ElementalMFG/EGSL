import { readFileSync } from 'node:fs'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import type { Database } from '@/types/database'

// The three typed factories of 001 Task 5. Only `next/headers` is mocked: the clients are real, and
// a stubbed `fetch` records what they would send.

const jar = vi.hoisted(() => {
  const values = new Map<string, string>()
  return {
    values,
    getAll: vi.fn(() => Array.from(values, ([name, value]) => ({ name, value }))),
    set: vi.fn<(name: string, value: string, options?: object) => void>(),
  }
})

vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: jar.getAll,
    get: (name: string) => {
      const value = jar.values.get(name)
      return value === undefined ? undefined : { name, value }
    },
    set: jar.set,
  }),
}))

const URL_ = 'http://127.0.0.1:54321'
const PUBLISHABLE = 'publishable-fake'
const SERVER_ONLY_VALUE = 'server-fake'
// supabase-js derives the auth cookie name from the first label of the host.
const AUTH_COOKIE = 'sb-127-auth-token'

const fetchMock = vi.fn<typeof fetch>()

const user = { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated' }

function session(accessToken: string, expiresInSeconds: number) {
  return {
    access_token: accessToken,
    refresh_token: 'refresh-fake',
    token_type: 'bearer',
    expires_in: expiresInSeconds,
    expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
    user,
  }
}

/** Sends one query through the client and returns what reached `fetch`. */
async function sentBy(client: SupabaseClient<Database>) {
  fetchMock.mockClear()
  await client.from('admin_users').select('user_id')
  const call = fetchMock.mock.calls.find(([input]) => String(input).includes('/rest/v1/'))
  if (!call) throw new Error('the client sent no REST request')
  const headers = new Headers(call[1]?.headers)
  return {
    url: String(call[0]),
    apikey: headers.get('apikey'),
    authorization: headers.get('authorization'),
  }
}

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
const imports = (path: string) =>
  Array.from(read(path).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g), (m) => m[1])

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_)
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', PUBLISHABLE)
  vi.stubEnv('SUPABASE_SECRET_KEY', SERVER_ONLY_VALUE)
  vi.stubEnv('AUTH_HASH_KEY', 'hash-fake-'.repeat(4))
  vi.stubEnv('JOBS_SECRET', 'jobs-fake-'.repeat(4))
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost:3000')
  for (const key of [
    'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'RESEND_API_KEY',
    'EMAIL_FROM',
    'OWNER_ALERT_EMAIL',
  ]) {
    vi.stubEnv(key, undefined)
  }
  jar.values.clear()
  jar.getAll.mockClear()
  jar.set.mockReset()
  fetchMock.mockReset()
  fetchMock.mockImplementation(async () => Response.json([]))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('createServerSupabase', () => {
  const load = async () => (await import('@/lib/supabase/server')).createServerSupabase

  it('returns a typed client for the project, using the publishable key', async () => {
    const client = await (await load())()
    expectTypeOf(client).toEqualTypeOf<SupabaseClient<Database>>()

    const sent = await sentBy(client)
    expect(sent.url.startsWith(`${URL_}/rest/v1/admin_users`)).toBe(true)
    expect(sent.apikey).toBe(PUBLISHABLE)
    expect(sent.authorization).toBe(`Bearer ${PUBLISHABLE}`)
  })

  it("acts as the user in the request's cookies, with a new client per call", async () => {
    const createServerSupabase = await load()

    jar.values.set(AUTH_COOKIE, JSON.stringify(session('first-visitor', 3600)))
    const first = await createServerSupabase()
    expect((await sentBy(first)).authorization).toBe('Bearer first-visitor')

    jar.values.set(AUTH_COOKIE, JSON.stringify(session('second-visitor', 3600)))
    const second = await createServerSupabase()
    expect(second).not.toBe(first)
    expect((await sentBy(second)).authorization).toBe('Bearer second-visitor')
  })

  describe('when the session has expired', () => {
    beforeEach(() => {
      jar.values.set(AUTH_COOKIE, JSON.stringify(session('stale', -60)))
      fetchMock.mockImplementation(async (input) =>
        Response.json(String(input).includes('/auth/v1/token') ? session('renewed', 3600) : []),
      )
    })

    it('writes the refreshed session back to the cookies', async () => {
      const client = await (await load())()
      const { data } = await client.auth.getSession()

      expect(data.session?.access_token).toBe('renewed')
      expect(jar.set).toHaveBeenCalledWith(
        expect.stringContaining(AUTH_COOKIE),
        expect.any(String),
        expect.any(Object),
      )
    })

    // Next.js throws from `cookies().set` while a Server Component renders; `proxy.ts` refreshes.
    it('still works where cookies are read-only', async () => {
      jar.set.mockImplementation(() => {
        throw new Error('Cookies can only be modified in a Server Action or Route Handler')
      })
      const client = await (await load())()
      const { data, error } = await client.auth.getSession()

      expect(error).toBeNull()
      expect(data.session?.access_token).toBe('renewed')
      expect(jar.set).toHaveBeenCalled()
    })
  })
})

describe('createBrowserSupabase', () => {
  it('returns a typed client using the publishable key, with no server key present', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', undefined)
    const { createBrowserSupabase } = await import('@/lib/supabase/client')
    const client = createBrowserSupabase()
    expectTypeOf(client).toEqualTypeOf<SupabaseClient<Database>>()

    const sent = await sentBy(client)
    expect(sent.url.startsWith(`${URL_}/rest/v1/admin_users`)).toBe(true)
    expect(sent.apikey).toBe(PUBLISHABLE)
  })

  it('imports neither the server environment nor the secret key', () => {
    const source = read('lib/supabase/client.ts')
    expect(source).not.toContain('SUPABASE_SECRET_KEY')
    expect(imports('lib/supabase/client.ts').filter((s) => /env\/server|\/admin/.test(s!))).toEqual([])
  })
})

describe('createAdminSupabase', () => {
  const load = async () => (await import('@/lib/supabase/admin')).createAdminSupabase

  it('returns a typed client using the secret key', async () => {
    const client = (await load())()
    expectTypeOf(client).toEqualTypeOf<SupabaseClient<Database>>()

    const sent = await sentBy(client)
    expect(sent.url.startsWith(`${URL_}/rest/v1/admin_users`)).toBe(true)
    expect(sent.apikey).toBe(SERVER_ONLY_VALUE)
    expect(sent.authorization).toBe(`Bearer ${SERVER_ONLY_VALUE}`)
  })

  it("never takes on the visitor's session", async () => {
    jar.values.set(AUTH_COOKIE, JSON.stringify(session('visitor', 3600)))
    const client = (await load())()

    expect((await sentBy(client)).authorization).toBe(`Bearer ${SERVER_ONLY_VALUE}`)
    expect(jar.getAll).not.toHaveBeenCalled()
  })

  it('neither persists nor refreshes a session', async () => {
    const client = (await load())()
    // Protected in auth-js; bracket access is the type-safe way to read them.
    expect(client.auth['persistSession']).toBe(false)
    expect(client.auth['autoRefreshToken']).toBe(false)
  })

  it('imports server-only, so client code cannot import it', () => {
    expect(read('lib/supabase/admin.ts')).toMatch(/^import ['"]server-only['"]/m)
  })
})
