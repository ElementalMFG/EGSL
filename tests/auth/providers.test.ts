import { generateKeyPairSync, type KeyObject, sign } from 'node:crypto'
import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cookieStore,
  EMAIL,
  fakeService,
  PERSON,
  readCookie,
  refusal,
  session,
  SESSION,
  SESSION_COOKIE,
  stubEnvironment,
  unreachable,
  user,
  VISITOR,
} from './fake-service'

// 006 T042, T043: Apple in lib/auth/providers.ts and lib/auth/apple-token.ts. Apple's keys are a pair of our own;
// replaced are only `fetch` and the request of Next.js. Google and Microsoft are in service.test.ts.

const request = vi.hoisted(() => ({ cookies: undefined as unknown, headers: new Headers() }))
vi.mock('next/headers', () => ({
  cookies: async () => request.cookies,
  headers: async () => request.headers,
}))

const KEYS = 'GET /auth/keys'
const LINK = 'POST auth/admin/generate_link'
const VERIFY = 'POST auth/verify'
const OPEN = 'POST rpc/open_apple_session'
const RENEW = 'POST auth/token?refresh_token'
const CLIENT = 'com.example.test.web'
const SUBJECT = '001234.abcdef.0001'
const HASH = 'hashed-token-of-the-link'

const pair = () => generateKeyPairSync('rsa', { modulusLength: 2048 })
const apple = pair()
const stranger = pair()
const jwkOf = (key: KeyObject, kid: string) => ({
  ...key.export({ format: 'jwk' }),
  kid,
  use: 'sig',
  alg: 'RS256',
})

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
const now = () => Math.floor(Date.now() / 1000)

let service: ReturnType<typeof fakeService>
let cookies: ReturnType<typeof cookieStore>
let logged: unknown[][]
let nonce = ''

/** A token as Apple makes it. `undefined` leaves a claim out. */
function appleToken(
  claims: Record<string, unknown> = {},
  { key = apple.privateKey, header = {} }: { key?: KeyObject; header?: Record<string, unknown> } = {},
) {
  const text = `${part({ alg: 'RS256', kid: 'one', ...header })}.${part({
    iss: 'https://appleid.apple.com',
    aud: CLIENT,
    sub: SUBJECT,
    iat: now(),
    exp: now() + 600,
    nonce,
    nonce_supported: true,
    email: EMAIL,
    email_verified: true,
    ...claims,
  })}`
  return `${text}.${sign('sha256', Buffer.from(text), key).toString('base64url')}`
}

const made = (fields: Record<string, unknown> = {}) => ({
  ...user(fields),
  hashed_token: HASH,
  email_otp: '12345678',
  action_link: 'http://localhost/secret-link',
  redirect_to: '',
  verification_type: 'magiclink',
})

const load = () => import('@/lib/auth/providers')
async function start(input: { next: unknown; stay: boolean } = { next: '/contact', stay: false }) {
  const { startApple } = await load()
  const started = await startApple(input)
  if (!started.ok) throw new Error(started.reason)
  nonce = started.nonce
  return started
}
const finish = async (token = appleToken(), name?: unknown) => (await load()).finishApple({ token, name })
const results = () => service.bodies('POST rpc/sign_in_result').map((body) => body.p_result)
const savedSession = () => cookies.written.get(SESSION_COOKIE)
/** What was asked of the sign-in service and the database, without Apple's keys. */
const asked = () => service.whats().filter((what) => what !== KEYS)
const refused = (reason: string) => ({ ok: false, reason })

beforeEach(() => {
  vi.resetModules()
  stubEnvironment({ AUTH_PROVIDERS: 'apple', NEXT_PUBLIC_APPLE_CLIENT_ID: CLIENT })
  service = fakeService()
  service.on(KEYS, { keys: [jwkOf(apple.publicKey, 'one')] })
  service.on(LINK, made())
  service.on(VERIFY, session({ amr: [{ method: 'otp', timestamp: now() }] }))
  service.on(OPEN, null)
  service.on(RENEW, session({ amr: [{ method: 'oauth', timestamp: now() }] }))
  cookies = cookieStore()
  request.cookies = cookies
  request.headers = new Headers({ 'x-forwarded-for': VISITOR })
  vi.stubGlobal('fetch', service.fetch)
  logged = []
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...parts) => void logged.push(parts))
  }
})

afterEach(() => {
  const log = inspect(logged, { depth: 10 })
  for (const secret of [EMAIL, HASH, SUBJECT, 'secret-link', 'eyJ', 'refresh-fake', 'secret detail']) {
    expect(log).not.toContain(secret)
  }
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('startApple', () => {
  it('gives a new random value each time and keeps it where no script reads it', async () => {
    const first = (await start()).nonce
    const kept = cookies.written.get('eg-apple')
    expect(kept?.options).toMatchObject({ httpOnly: true, sameSite: 'lax', maxAge: 15 * 60 })
    expect(kept?.value).not.toContain(first)
    expect(first).toMatch(/^[\w-]{43}$/)
    expect((await start()).nonce).not.toBe(first)
    expect(service.calls).toHaveLength(0)
  })

  it('neither begins nor ends while Apple is not offered', async () => {
    stubEnvironment({ AUTH_PROVIDERS: 'google,azure' })
    const { startApple } = await load()
    expect(await startApple({ next: '/', stay: false })).toEqual(refused('not_offered'))
    expect(await finish()).toEqual(refused('not_offered'))
    expect(service.calls).toHaveLength(0)
  })
})

describe('finishApple', () => {
  it('opens the account of the proven address and leads back', async () => {
    await start({ next: '/contact', stay: true })
    expect(await finish(appleToken({ email: ' Person@Example.test ' }))).toEqual({
      ok: true,
      access: 'customer',
      next: '/contact',
    })
    expect(service.bodies('POST rpc/sign_in_gate')[0]).toMatchObject({ p_kind: 'apple' })
    expect(service.bodies(LINK)).toMatchObject([{ type: 'magiclink', email: EMAIL }])
    expect(service.bodies(VERIFY)).toMatchObject([{ token_hash: HASH, type: 'email' }])
    expect(results()).toEqual(['ok'])
    expect(savedSession()?.options.maxAge).toBeGreaterThan(0)
  })

  it('never leads to another website', async () => {
    await start({ next: 'https://elsewhere.test/', stay: false })
    expect(await finish()).toMatchObject({ ok: true, next: '/customer' })
  })

  it('takes the mark of an emailed code from the session, renews it, and only then saves it', async () => {
    await start()
    service.on(RENEW, () => {
      expect(savedSession()).toBeUndefined()
      return Response.json(session({ amr: [{ method: 'oauth', timestamp: now() }] }))
    })
    await finish()
    const order = [VERIFY, OPEN, RENEW, 'POST rpc/my_access']
    expect(asked().filter((what) => order.includes(what))).toEqual(order)
    expect(service.bodies(OPEN)).toEqual([
      { p_user: PERSON, p_session: SESSION, p_apple_id: SUBJECT, p_is_new: false },
    ])
    const { access_token } = readCookie(savedSession()!.value)
    const claims = JSON.parse(Buffer.from(access_token.split('.')[1]!, 'base64url').toString()) as object
    expect(claims).toMatchObject({ amr: [{ method: 'oauth' }] })
  })

  it.each([
    ['the database does not change the session', OPEN, () => refusal(500, 'P0002')],
    ['the database does not answer', OPEN, unreachable],
    ['the renewal is refused', RENEW, () => refusal(400, 'refresh_token_not_found')],
    ['the renewal gets no answer', RENEW, unreachable],
  ])('ends the session and saves nothing when %s', async (_, what, answer) => {
    await start()
    service.on(what, answer)
    expect(await finish()).toEqual(refused('down'))
    expect(asked()).toContain('POST auth/logout')
    expect(savedSession()).toBeUndefined()
    expect(results()).toEqual(['refused'])
  })

  it.each([
    ['otp_expired', 403, 'start_again'],
    ['user_banned', 403, 'start_again'],
    ['over_request_rate_limit', 429, 'paused'],
    ['unexpected_failure', 500, 'down'],
  ])('answers %s of the service with %s %s, and counts no wrong try', async (code, status, reason) => {
    await start()
    service.on(VERIFY, () => refusal(status, code))
    expect(await finish()).toEqual(refused(reason))
    expect(results()).toEqual(['refused'])
    expect(savedSession()).toBeUndefined()
  })

  it('asks for no link while the person is paused', async () => {
    await start()
    service.on('POST rpc/sign_in_gate', [{ decision: 'paused', event_id: 41 }])
    expect(await finish()).toEqual(refused('paused'))
    expect(asked()).not.toContain(LINK)
  })

  it('makes an unconfirmed account again that holds the identity of a provider', async () => {
    await start()
    const answers = [
      made({ email_confirmed_at: null, identities: [{ provider: 'email' }, { provider: 'azure' }] }),
      made({ email_confirmed_at: null }),
    ]
    service.on(LINK, () => Response.json(answers.shift()))
    service.on('DELETE auth/admin/users/:id', {})
    expect(await finish()).toMatchObject({ ok: true })
    expect(asked()).toContain('DELETE auth/admin/users/:id')
    expect(answers).toEqual([])
  })

  it.each([
    ['a new account gets the name', null, { firstName: ' Ann ', lastName: 'Lee' }, 'Ann Lee'],
    ['one part is enough', null, { lastName: 'Lee' }, 'Lee'],
    ['an account that was there does not', '2027-01-01T00:00:00Z', { firstName: 'Ann' }, undefined],
    ['nonsense is no name', null, { firstName: 7 }, undefined],
    ['nor is nothing', null, { firstName: ' ' }, undefined],
    ['a long one is cut', null, { firstName: 'a'.repeat(200) }, 'a'.repeat(120)],
  ])('%s', async (_, confirmed, name, given) => {
    await start()
    service.on(LINK, made({ email_confirmed_at: confirmed }))
    expect(await finish(appleToken(), name)).toMatchObject({ ok: true })
    expect(service.bodies(OPEN)[0]?.p_name).toBe(given)
    expect(service.bodies(OPEN)[0]?.p_is_new).toBe(confirmed === null)
  })
})

describe('the step before', () => {
  it('is needed', async () => {
    expect(await finish()).toEqual(refused('start_again'))
    expect(service.calls).toHaveLength(0)
  })

  it.each(['right', 'wrong'])('counts once, after a %s token', async (kind) => {
    await start()
    const sealed = cookies.brought.get('eg-apple')
    await finish(kind === 'right' ? appleToken() : 'nonsense')
    expect(sealed).toBeTruthy()
    expect(cookies.brought.has('eg-apple')).toBe(false)
    expect(cookies.written.get('eg-apple')?.options.maxAge).toBe(0)
    expect(await finish()).toEqual(refused('start_again'))
  })

  it('is too old after 15 minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    await start()
    vi.setSystemTime(Date.now() + 15 * 60_000)
    expect(await finish()).toEqual(refused('start_again'))
    expect(service.calls).toHaveLength(0)
  })

  it('cannot be the one of another provider', async () => {
    stubEnvironment({ AUTH_PROVIDERS: 'google,apple', NEXT_PUBLIC_APPLE_CLIENT_ID: CLIENT })
    const { startProvider } = await load()
    await startProvider('google', { next: '/', stay: false })
    cookies.brought.set('eg-apple', cookies.brought.get('eg-provider')!)
    expect(await finish()).toEqual(refused('start_again'))
  })
})

describe("Apple's token", () => {
  const cut = (token: string, change: (parts: string[]) => void) => {
    const parts = token.split('.')
    change(parts)
    return parts.join('.')
  }
  const withSecret = () => {
    // Signed with the public key as if it were a shared secret, or not at all.
    return cut(appleToken({}, { header: { alg: 'HS256' } }), (parts) => void (parts[2] = part('x')))
  }

  it.each<[string, () => string]>([
    ['from another key', () => appleToken({}, { key: stranger.privateKey })],
    ['with changed claims', () => cut(appleToken(), (parts) => void (parts[1] = part({ email: EMAIL })))],
    ['without a signature', () => cut(appleToken(), (parts) => void (parts[2] = ''))],
    ['with the algorithm "none"', () => appleToken({}, { header: { alg: 'none' } })],
    ['with a shared secret', withSecret],
    ['with another algorithm of the same key', () => appleToken({}, { header: { alg: 'RS512' } })],
    ['with conditions we do not know', () => appleToken({}, { header: { crit: ['exp'] } })],
    ['without a key name', () => appleToken({}, { header: { kid: undefined } })],
    ['of another issuer', () => appleToken({ iss: 'https://appleid.apple.com.example.test' })],
    ['of an issuer with a slash', () => appleToken({ iss: 'https://appleid.apple.com/' })],
    ['for another website', () => appleToken({ aud: 'com.example.other' })],
    ['for several websites', () => appleToken({ aud: [CLIENT, 'com.example.other'] })],
    ['that has ended', () => appleToken({ exp: now() - 1 })],
    ['without an end', () => appleToken({ exp: undefined })],
    ['from the future', () => appleToken({ iat: now() + 120 })],
    ['without a beginning', () => appleToken({ iat: undefined })],
    ['of another visit', () => appleToken({ nonce: 'x'.repeat(43) })],
    ['without our value', () => appleToken({ nonce: undefined, nonce_supported: false })],
    ['without a person', () => appleToken({ sub: undefined })],
    ['that is none', () => 'nonsense'],
    ['that is empty', () => ''],
    ['that is far too long', () => appleToken({ more: 'x'.repeat(20_000) })],
  ])('%s is refused, and nothing is asked of the service', async (_, token) => {
    await start()
    expect(await finish(token())).toEqual(refused('start_again'))
    expect(asked()).toEqual([])
    expect(savedSession()).toBeUndefined()
  })

  it.each([
    ['no address', { email: undefined }],
    ['an empty address', { email: '' }],
    ['something that is no address', { email: 'person' }],
    ['an unproven address', { email_verified: false }],
    ['an unproven address, in words', { email_verified: 'false' }],
    ['a number for a proof', { email_verified: 1 }],
    ['no word about it', { email_verified: undefined }],
  ])('with %s leads to the email link', async (_, claims) => {
    await start()
    expect(await finish(appleToken(claims))).toEqual(refused('unconfirmed'))
    expect(asked()).toEqual([])
  })

  it.each<[string, Record<string, unknown>]>([
    ['the newer name of Apple', { iss: 'https://account.apple.com' }],
    ['a proof in words', { email_verified: 'true' }],
    ['a clock a little ahead of ours', { iat: now() + 5 }],
    ['a hidden address', { email: 'x7@privaterelay.appleid.com', is_private_email: 'true' }],
  ])('may have %s', async (_, claims) => {
    await start()
    expect(await finish(appleToken(claims))).toMatchObject({ ok: true })
  })

  it('writes down which check failed, as a wrong setting would refuse everybody', async () => {
    await start()
    await finish(appleToken({ aud: 'com.example.other' }))
    expect(logged).toEqual([["Sign-in: checking Apple's token failed (aud)"]])
  })
})

describe("Apple's keys", () => {
  const fetched = () => service.whats().filter((what) => what === KEYS).length
  const again = async (token?: () => string) => {
    await start()
    return finish(token?.())
  }
  const second = () => appleToken({}, { key: stranger.privateKey, header: { kid: 'two' } })

  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }))

  it('come from Apple, are kept, and are fetched anew after an hour', async () => {
    await again()
    await again()
    expect(fetched()).toBe(1)
    expect(service.calls.find(({ what }) => what === KEYS)?.url.href).toBe(
      'https://appleid.apple.com/auth/keys',
    )
    vi.setSystemTime(Date.now() + 61 * 60_000)
    await again()
    expect(fetched()).toBe(2)
  })

  it('are fetched again for a new key', async () => {
    await again()
    vi.setSystemTime(Date.now() + 31_000)
    service.on(KEYS, { keys: [jwkOf(apple.publicKey, 'one'), jwkOf(stranger.publicKey, 'two')] })
    expect(await again(second)).toMatchObject({ ok: true })
    expect(fetched()).toBe(2)
  })

  it('are not fetched for each made-up key', async () => {
    await again()
    vi.setSystemTime(Date.now() + 31_000)
    for (let n = 0; n < 5; n++) expect(await again(second)).toEqual(refused('start_again'))
    expect(fetched()).toBe(2)
  })

  it.each([
    ['does not answer', unreachable],
    ['answers with a fault', () => new Response('no', { status: 503 })],
    ['answers with something else', () => Response.json({ hello: 1 })],
  ])('are missing while Apple %s', async (_, answer) => {
    service.on(KEYS, answer)
    expect(await again()).toEqual(refused('down'))
    expect(asked()).toEqual([])
    service.on(KEYS, { keys: [jwkOf(apple.publicKey, 'one')] })
    expect(await again()).toMatchObject({ ok: true })
  })

  it.each([
    ['is for something else', { use: 'enc' }],
    ['is for another algorithm', { alg: 'RS512' }],
  ])('a key that %s does not count', async (_, fields) => {
    service.on(KEYS, { keys: [{ ...jwkOf(apple.publicKey, 'one'), ...fields }] })
    expect(await again()).toEqual(refused('start_again'))
  })
})
