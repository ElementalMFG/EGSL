import { generateKeyPairSync, randomUUID, sign } from 'node:crypto'
import { vi } from 'vitest'

// The sign-in service and the database as the server module meets them: at `fetch`. Nothing of ours is
// replaced. A test says what a call answers and then reads what was asked.

export const SERVICE_URL = 'http://127.0.0.1:54321'
export const PUBLISHABLE = 'publishable-fake'
export const SECRET = 'server-fake'
export const SESSION_COOKIE = 'sb-127-auth-token'
export const VISITOR = '203.0.113.7'

// One key for the run: auth-js keeps the public half for ten minutes.
const keys = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const jwk = { ...keys.publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'ES256', use: 'sig' }

export const PERSON = '00000000-0000-4000-8000-000000000001'
export const SESSION = '00000000-0000-4000-8000-0000000000aa'
export const EMAIL = 'person@example.test'

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
const now = () => Math.floor(Date.now() / 1000)

export function token(claims: Record<string, unknown> = {}) {
  const payload = {
    sub: PERSON,
    email: EMAIL,
    role: 'authenticated',
    aal: 'aal1',
    session_id: SESSION,
    exp: now() + 3600,
    ...claims,
  }
  const text = `${part({ alg: 'ES256', typ: 'JWT', kid: 'test' })}.${part(payload)}`
  const signature = sign('sha256', Buffer.from(text), { key: keys.privateKey, dsaEncoding: 'ieee-p1363' })
  return `${text}.${signature.toString('base64url')}`
}

export const user = (fields: Record<string, unknown> = {}) => ({
  id: PERSON,
  aud: 'authenticated',
  email: EMAIL,
  email_confirmed_at: '2027-01-01T00:00:00Z',
  created_at: '2027-01-01T00:00:00Z',
  identities: [{ provider: 'email' }],
  ...fields,
})

export const session = (claims: Record<string, unknown> = {}, lifetime = 3600, person = user()) => ({
  access_token: token({ ...claims, exp: now() + lifetime }),
  refresh_token: 'refresh-fake',
  token_type: 'bearer',
  expires_in: lifetime,
  expires_at: now() + lifetime,
  user: person,
})

/** A session as the browser brings it back. */
export const sessionCookie = (value: object = session()) => ({
  name: SESSION_COOKIE,
  value: `base64-${part(value)}`,
})
export const readCookie = (value: string) =>
  JSON.parse(Buffer.from(value.replace(/^base64-/, ''), 'base64url').toString()) as { access_token: string }

export type Call = {
  /** `POST auth/token?password`, `POST rpc/my_access`, `GET customers` */
  what: string
  url: URL
  headers: Headers
  body: Record<string, unknown>
}
type Answer = (call: Call) => Response | Promise<Response>

export const refusal = (status: number, code: string) =>
  Response.json({ code: status, error_code: code, msg: `secret detail about ${EMAIL}` }, { status })
/** What a call gets when nobody listens. */
export const unreachable: Answer = () => {
  throw new TypeError('fetch failed')
}

/** What a call gets from a service that hangs. The stand-in still gives up when the caller does. */
export const frozen: Answer = () => new Promise(() => {})
/** Lets every time limit pass fifty times as fast, and collects them. */
export function fastLimits() {
  const limits: number[] = []
  const real = AbortSignal.timeout.bind(AbortSignal)
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
    limits.push(ms)
    return real(ms / 50)
  })
  return limits
}

export function fakeService() {
  const calls: Call[] = []
  const answers = new Map<string, Answer>()
  const on = (what: string, answer: Answer | object | string | boolean | number | null) =>
    void answers.set(what, typeof answer === 'function' ? (answer as Answer) : () => Response.json(answer))

  on('GET auth/.well-known/jwks.json', { keys: [jwk] })
  on('GET auth/health', { name: 'GoTrue' })
  on('POST auth/logout', () => new Response(null, { status: 204 }))
  on('GET auth/admin/users/:id', () => Response.json(user()))
  on('POST rpc/sign_in_gate', [{ decision: 'ok', event_id: 41 }])
  on('POST rpc/sign_in_result', false)
  on('POST rpc/email_gate', 'ok')
  on('POST rpc/my_access', 'customer')
  on('POST rpc/touch_admin_session', false)
  on('POST rpc/enqueue_job', 1)
  on('GET customers', [])
  on('PATCH customers', () => new Response(null, { status: 204 }))
  on('GET admin_apps', [])

  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    const path = url.pathname
      .replace(/^\/auth\/v1\//, 'auth/')
      .replace(/^\/rest\/v1\//, '')
      .replace(/[0-9a-f-]{36}/, ':id')
    const grant = url.searchParams.get('grant_type')
    const text = typeof init?.body === 'string' ? init.body : ''
    const call: Call = {
      what: `${init?.method ?? 'GET'} ${path}${grant ? `?${grant}` : ''}`,
      url,
      headers: new Headers(init?.headers),
      body: text ? (JSON.parse(text) as Record<string, unknown>) : {},
    }
    calls.push(call)
    const answer = answers.get(call.what)
    if (!answer) throw new Error(`the test has no answer for ${call.what}`)
    const signal = init?.signal
    if (!signal) return answer(call)
    return Promise.race([
      answer(call),
      new Promise<never>((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true }),
      ),
    ])
  })

  return {
    calls,
    on,
    fetch: fetchMock,
    whats: () => calls.map((call) => call.what),
    /** The bodies of every call of this kind. */
    bodies: (what: string) => calls.filter((call) => call.what === what).map((call) => call.body),
  }
}

export function stubEnvironment(more: Record<string, string | undefined> = {}) {
  const values: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: SERVICE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE,
    SUPABASE_SECRET_KEY: SECRET,
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    AUTH_HASH_KEY: 'hash-fake-'.repeat(4),
    JOBS_SECRET: 'jobs-fake-'.repeat(4),
    AUTH_PROVIDERS: 'google,azure',
    TRUST_PROXY_HEADER: '1',
    VERCEL: undefined,
    RESEND_API_KEY: undefined,
    EMAIL_FROM: undefined,
    OWNER_ALERT_EMAIL: undefined,
    MAILPIT_URL: undefined,
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: undefined,
    STRIPE_SECRET_KEY: undefined,
    STRIPE_WEBHOOK_SECRET: undefined,
    NEXT_PUBLIC_APPLE_CLIENT_ID: undefined,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: undefined,
    TURNSTILE_SECRET_KEY: undefined,
    ...more,
  }
  for (const [key, value] of Object.entries(values)) vi.stubEnv(key, value)
}

export type SetCookie = { value: string; options: Record<string, unknown> }

/** The cookies of one request, as `next/headers` gives them to an action. */
export function cookieStore() {
  const brought = new Map<string, string>()
  const written = new Map<string, SetCookie>()
  return {
    brought,
    written,
    getAll: () => Array.from(brought, ([name, value]) => ({ name, value })),
    get: (name: string) => (brought.has(name) ? { name, value: brought.get(name)! } : undefined),
    set: (name: string, value: string, options: Record<string, unknown> = {}) => {
      written.set(name, { value, options })
      if (options.maxAge === 0) brought.delete(name)
      else brought.set(name, value)
    },
  }
}

export const uuid = randomUUID
