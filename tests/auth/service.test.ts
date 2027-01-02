import { createHash } from 'node:crypto'
import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cookieStore,
  EMAIL,
  fakeService,
  fastLimits,
  frozen,
  PERSON,
  PUBLISHABLE,
  readCookie,
  refusal,
  SECRET,
  SERVICE_URL,
  session,
  SESSION,
  SESSION_COOKIE,
  sessionCookie,
  stubEnvironment,
  unreachable,
  user,
  uuid,
  VISITOR,
} from './fake-service'

// 006 T018: lib/auth/service.ts. Replaced are only `fetch`, the request of Next.js and the sending of email.

const request = vi.hoisted(() => ({
  cookies: undefined as unknown,
  headers: new Headers(),
  later: [] as (() => unknown)[],
}))
vi.mock('next/headers', () => ({
  cookies: async () => request.cookies,
  headers: async () => request.headers,
}))
vi.mock('next/server', () => ({ after: (work: () => unknown) => void request.later.push(work) }))
const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }))
vi.mock('@/lib/email/send', () => ({ sendEmail }))

const PASSWORD = 'violet kettle drifting north'
const CODE = '12345678'
const APP_CODE = '123456'
const PHONE = '00000000-0000-4000-8000-0000000000f1'
const TABLET = '00000000-0000-4000-8000-0000000000f2'
const LINK = 'hashed-token-of-the-link'

let service: ReturnType<typeof fakeService>
let cookies: ReturnType<typeof cookieStore>
let logged: unknown[][]
const load = async () => ({
  ...(await import('@/lib/auth/service')),
  ...(await import('@/lib/auth/admin-apps')),
  ...(await import('@/lib/auth/providers')),
})
const signedIn = (claims: Record<string, unknown> = {}) => {
  const { name, value } = sessionCookie(session(claims))
  cookies.brought.set(name, value)
}
const results = () => service.bodies('POST rpc/sign_in_result').map((body) => body.p_result)
const savedSession = () => cookies.written.get(SESSION_COOKIE)
const sendLater = async () => {
  for (const work of request.later.splice(0)) await work()
}

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true, advanceTimeDelta: 200 })
  stubEnvironment()
  service = fakeService()
  cookies = cookieStore()
  request.cookies = cookies
  request.headers = new Headers({
    'x-forwarded-for': VISITOR,
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Firefox/140.0',
  })
  request.later = []
  sendEmail.mockReset().mockResolvedValue('sent')
  vi.stubGlobal('fetch', service.fetch)
  logged = []
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...parts) => void logged.push(parts))
  }
})

afterEach(() => {
  // For every test here: whatever happened, nothing private reached the log (FR-025).
  const log = inspect(logged, { depth: 10 })
  for (const secret of [
    EMAIL,
    PASSWORD,
    CODE,
    APP_CODE,
    LINK,
    'refresh-fake',
    'eyJ',
    SECRET,
    'secret detail',
  ]) {
    expect(log).not.toContain(secret)
  }
  // And every call to the service says who is asking.
  for (const call of service.calls.filter(({ what }) => what.includes(' auth/'))) {
    expect(`${call.what} ${call.headers.get('sb-forwarded-for')}`).toBe(`${call.what} ${VISITOR}`)
    expect(call.headers.get('apikey')).toBe(SECRET)
  }
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('signInWithPassword', () => {
  const signIn = async (more: { stay?: boolean; checkedForRobots?: boolean } = {}) =>
    (await load()).signInWithPassword({
      email: ` ${EMAIL.toUpperCase()} `,
      password: PASSWORD,
      stay: false,
      checkedForRobots: true,
      ...more,
    })

  beforeEach(() => service.on('POST auth/token?password', session()))

  it('asks the gate, then the service, and closes the try', async () => {
    service.on('GET customers', [{ id: PERSON }])
    expect(await signIn()).toEqual({ ok: true, access: 'customer' })

    const order = service.whats().filter((what) => /sign_in|password/.test(what))
    expect(order).toEqual(['POST rpc/sign_in_gate', 'POST auth/token?password', 'POST rpc/sign_in_result'])
    const [gate] = service.bodies('POST rpc/sign_in_gate')
    expect(gate).toMatchObject({ p_kind: 'password', p_user_id: PERSON, p_ip: VISITOR })
    expect(gate?.p_address_hash).toMatch(/^\\x[0-9a-f]{64}$/)
    expect(service.bodies('POST rpc/sign_in_result')[0]).toMatchObject({
      p_event_id: 41,
      p_result: 'ok',
      p_user_id: PERSON,
      p_device: 'Firefox on Windows',
    })
  })

  it('reads the access with the token of the person, never with the secret key', async () => {
    await signIn()
    const asked = service.calls.find(({ what }) => what === 'POST rpc/my_access')
    expect(asked?.headers.get('apikey')).toBe(PUBLISHABLE)
    expect(asked?.headers.get('authorization')).toMatch(/^Bearer eyJ/)
  })

  it('saves the session where scripts cannot read it, until the browser closes', async () => {
    await signIn()
    expect(savedSession()?.options).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: false,
    })
    expect(savedSession()?.options).not.toHaveProperty('maxAge')
    expect(savedSession()?.options).not.toHaveProperty('expires')
  })

  it('keeps the session longer with "Stay signed in", and remembers that', async () => {
    await signIn({ stay: true })
    expect(savedSession()?.options.maxAge).toBeGreaterThan(30 * 86_400)
    expect(cookies.written.get('eg-stay')).toMatchObject({ value: '1', options: { httpOnly: true } })
  })

  it('never keeps an admin signed in', async () => {
    service.on('POST rpc/my_access', 'admin_code')
    expect(await signIn({ stay: true })).toEqual({ ok: true, access: 'admin_code' })
    expect(savedSession()?.options).not.toHaveProperty('maxAge')
    expect(cookies.brought.has('eg-stay')).toBe(false)
  })

  it('sends cookies over https only on an https site', async () => {
    stubEnvironment({
      NEXT_PUBLIC_SITE_URL: 'https://example.test',
      AUTH_HASH_KEY: 'a real looking key for hashes 0123456789',
      JOBS_SECRET: 'another real looking key for jobs 987654',
      RESEND_API_KEY: ['re', 'fake'].join('_'),
      EMAIL_FROM: 'site@example.test',
    })
    await signIn({ stay: true })
    expect([...cookies.written.values()].map(({ options }) => options.secure)).toEqual([true, true, true])
  })

  it('marks the browser with a random value and gives the database its hash only', async () => {
    await signIn()
    const mark = cookies.written.get('eg-browser')
    expect(Buffer.from(mark!.value, 'base64url')).toHaveLength(32)
    expect(mark?.options).toMatchObject({ httpOnly: true, maxAge: 400 * 86_400 })
    const hash = `\\x${createHash('sha256').update(mark!.value).digest('hex')}`
    expect(service.bodies('POST rpc/sign_in_result')[0]?.p_mark_hash).toBe(hash)
  })

  it('shows the gate the mark the browser has, and keeps it', async () => {
    const mark = Buffer.alloc(32, 7).toString('base64url')
    cookies.brought.set('eg-browser', mark)
    await signIn()
    const hash = `\\x${createHash('sha256').update(mark).digest('hex')}`
    expect(service.bodies('POST rpc/sign_in_gate')[0]?.p_mark_hash).toBe(hash)
    expect(cookies.brought.get('eg-browser')).toBe(mark)
  })

  it.each([
    ['a wrong password or an unknown address', 400, 'invalid_credentials'],
    ['an address that is not confirmed', 400, 'email_not_confirmed'],
  ])('says the same for %s', async (_, status, code) => {
    service.on('POST auth/token?password', () => refusal(status, code))
    expect(await signIn()).toEqual({ ok: false, reason: 'wrong' })
    expect(results()).toEqual(['wrong'])
    expect(cookies.written.size).toBe(0)
  })

  it('does not ask the service while the password is paused', async () => {
    service.on('POST rpc/sign_in_gate', [{ decision: 'paused', event_id: 41 }])
    expect(await signIn()).toEqual({ ok: false, reason: 'paused' })
    expect(service.whats()).not.toContain('POST auth/token?password')
    expect(results()).toEqual([])
  })

  describe('of a visitor who tries many addresses', () => {
    // A stand-in for the count, which is the database's: 130_visitor_gate.test.sql and tests/db prove the ten.
    beforeEach(() => {
      let wrong = 0
      service.on('POST auth/token?password', () => refusal(400, 'invalid_credentials'))
      service.on('POST rpc/sign_in_gate', ({ body }) => {
        const paused = body.p_strict === true && wrong >= 10
        if (!paused) wrong += 1
        return Response.json([{ decision: paused ? 'paused_visitor' : 'ok', event_id: 41 }])
      })
    })
    const tries = async (count: number, checkedForRobots: boolean) => {
      const { signInWithPassword } = await load()
      const answers = await Promise.all(
        Array.from({ length: count }, (_, n) =>
          signInWithPassword({
            email: `person-${n}@example.test`,
            password: PASSWORD,
            stay: false,
            checkedForRobots,
          }),
        ),
      )
      return answers.map((answer) => (answer.ok ? 'ok' : answer.reason))
    }

    it('asks the gate for a strict count, and hands on no password that it pauses', async () => {
      const answers = await tries(12, false)
      expect(answers.filter((answer) => answer === 'wrong')).toHaveLength(10)
      expect(answers.filter((answer) => answer === 'paused_visitor')).toHaveLength(2)
      // The service hears only of those.
      expect(service.bodies('POST auth/token?password')).toHaveLength(10)
    })

    it('asks for no strict count after a passed check', async () => {
      expect(new Set(await tries(12, true))).toEqual(new Set(['wrong']))
    })

    it('sends the mark of the browser along, which exempts it', async () => {
      await signIn({ checkedForRobots: false })
      expect(service.bodies('POST rpc/sign_in_gate')[0]).toMatchObject({
        p_strict: true,
        p_mark_hash: expect.stringMatching(/^\\x[0-9a-f]{64}$/),
      })
    })

    it('gives the same answer for an address with an account', async () => {
      await tries(10, false)
      const unknown = await signIn({ checkedForRobots: false })
      service.on('GET customers', [{ id: PERSON }])
      expect(await signIn({ checkedForRobots: false })).toEqual(unknown)
      expect(unknown).toEqual({ ok: false, reason: 'paused_visitor' })
    })
  })

  it('leaves the other ways open', async () => {
    service.on('POST auth/verify', session())
    const { signInWithCode } = await load()
    await signInWithCode({ email: EMAIL, code: CODE, stay: false })
    expect(service.bodies('POST rpc/sign_in_gate')).toMatchObject([{ p_kind: 'code', p_strict: false }])
  })

  it('takes at least 600 ms, whatever the result', async () => {
    for (const prepare of [
      () => service.on('POST auth/token?password', session()),
      () => service.on('POST auth/token?password', () => refusal(400, 'invalid_credentials')),
      () => service.on('POST rpc/sign_in_gate', [{ decision: 'paused', event_id: 41 }]),
      () => service.on('POST rpc/sign_in_gate', unreachable),
      () => service.on('POST rpc/sign_in_gate', [{ decision: 'paused_visitor', event_id: 41 }]),
    ]) {
      prepare()
      const start = performance.now()
      await signIn()
      // A timer may fire a little early.
      expect(performance.now() - start).toBeGreaterThan(590)
    }
  })

  it.each([
    ['cannot be reached', unreachable],
    ['answers with a fault', () => refusal(500, 'unexpected_failure')],
  ])('closes the try as "refused" when the service %s', async (_, answer) => {
    service.on('POST auth/token?password', answer)
    expect(await signIn()).toEqual({ ok: false, reason: 'down' })
    expect(results()).toEqual(['refused'])
  })

  it('does not call too many tries at the service a wrong password', async () => {
    service.on('POST auth/token?password', () => refusal(429, 'over_request_rate_limit'))
    expect(await signIn()).toEqual({ ok: false, reason: 'paused' })
    expect(results()).toEqual(['refused'])
  })

  it('asks nothing of the service when the limits cannot be read', async () => {
    service.on('POST rpc/sign_in_gate', () =>
      Response.json({ code: 'XX000', message: EMAIL }, { status: 500 }),
    )
    expect(await signIn()).toEqual({ ok: false, reason: 'down' })
    expect(service.whats()).not.toContain('POST auth/token?password')
  })

  it('hands out no session when the try cannot be closed, and ends it', async () => {
    service.on('POST rpc/sign_in_result', unreachable)
    expect(await signIn()).toEqual({ ok: false, reason: 'down' })
    expect(cookies.written.size).toBe(0)
    expect(service.whats()).toContain('POST auth/logout')
  })
})

describe('requestCode', () => {
  const made = (fields = {}, more = {}) => ({
    ...user(fields),
    action_link: 'http://service.test',
    email_otp: CODE,
    hashed_token: LINK,
    verification_type: 'magiclink',
    redirect_to: '',
    ...more,
  })
  const ask = async (kind: 'sign_in' | 'sign_up' | 'reset', more = {}) =>
    (await load()).requestCode(kind, { email: EMAIL, next: '/contact', checkedForRobots: true, ...more })

  beforeEach(() => service.on('POST auth/admin/generate_link', made()))

  it('looks at the service and the limits, answers, and only then makes the code', async () => {
    expect(await ask('sign_in')).toEqual({ ok: true })
    expect(service.whats()).toEqual(['GET auth/health', 'POST rpc/email_gate'])
    expect(sendEmail).not.toHaveBeenCalled()

    await sendLater()
    expect(service.whats().slice(2)).toEqual(['POST auth/admin/generate_link'])
    expect(sendEmail).toHaveBeenCalledExactlyOnceWith(
      'sign_in',
      EMAIL,
      {
        code: CODE,
        link: expect.stringMatching(
          new RegExp(
            `^http://localhost:3000/auth/confirm\\?token=${LINK}&kind=sign_in&next=%2Fcontact&again=[\\w-]+$`,
          ),
        ),
      },
      { key: expect.stringMatching(/^sign_in:[0-9a-f-]{36}$/), userId: PERSON },
    )
  })

  it('gives the gate the kind, the hash, the visitor, and whether a robot check was passed', async () => {
    await ask('reset')
    await ask('reset', { checkedForRobots: false })
    const [checked, unchecked] = service.bodies('POST rpc/email_gate')
    expect(checked).toMatchObject({ p_kind: 'reset', p_ip: VISITOR, p_strict: false })
    expect(checked?.p_address_hash).toMatch(/^\\x[0-9a-f]{64}$/)
    expect(unchecked?.p_strict).toBe(true)
  })

  it('calls nothing when the limit of the address is reached, and answers the same', async () => {
    service.on('POST rpc/email_gate', 'quiet')
    expect(await ask('sign_in')).toEqual({ ok: true })
    expect(request.later).toHaveLength(0)
  })

  it.each([
    ['used_up', () => service.on('POST rpc/email_gate', 'used_up')],
    ['down', () => service.on('GET auth/health', unreachable)],
    ['down', () => service.on('POST rpc/email_gate', unreachable)],
  ])('says %s honestly', async (reason, prepare) => {
    prepare()
    expect(await ask('sign_in')).toEqual({ ok: false, reason })
    expect(request.later).toHaveLength(0)
  })

  it('counts no request while the service is down', async () => {
    service.on('GET auth/health', unreachable)
    await ask('sign_in')
    expect(service.whats()).not.toContain('POST rpc/email_gate')
  })

  it('tells only the mailbox that an address has an account', async () => {
    const known = await ask('sign_up')
    await sendLater()
    service.on('POST auth/admin/generate_link', made({ email_confirmed_at: undefined }))
    expect(await ask('sign_up')).toEqual(known)
    await sendLater()
    expect(sendEmail.mock.calls.map(([kind]) => kind)).toEqual(['account_exists', 'sign_up'])
  })

  it('ends silently for a reset of an unknown address', async () => {
    service.on('POST auth/admin/generate_link', () => refusal(404, 'user_not_found'))
    expect(await ask('reset')).toEqual({ ok: true })
    await sendLater()
    expect(service.bodies('POST auth/admin/generate_link')).toMatchObject([
      { type: 'recovery', email: EMAIL },
    ])
    expect(sendEmail).not.toHaveBeenCalled()
    expect(logged).toEqual([])
  })

  it.each(['sign_in', 'sign_up', 'reset'] as const)(
    'makes an unconfirmed account with the identity of a provider again before a %s code goes out',
    async (kind) => {
      const codes = ['11111111', CODE]
      service.on('POST auth/admin/generate_link', () =>
        Response.json(
          codes.length === 2
            ? made(
                { email_confirmed_at: null, identities: [{ provider: 'email' }, { provider: 'azure' }] },
                { email_otp: codes.shift() },
              )
            : made(
                { id: uuid(), email_confirmed_at: null },
                { email_otp: codes.shift(), verification_type: 'signup' },
              ),
        ),
      )
      service.on('DELETE auth/admin/users/:id', {})
      await ask(kind)
      await sendLater()
      expect(service.whats().slice(2)).toEqual([
        'POST auth/admin/generate_link',
        // The library reads it before it deletes it.
        'GET auth/admin/users/:id',
        'DELETE auth/admin/users/:id',
        'POST auth/admin/generate_link',
      ])
      expect(sendEmail).toHaveBeenCalledOnce()
      expect(sendEmail.mock.calls[0]?.[2]).toMatchObject({ code: CODE })
    },
  )

  it('leaves a confirmed account with a provider alone', async () => {
    service.on('POST auth/admin/generate_link', made({ identities: [{ provider: 'azure' }] }))
    await ask('sign_in')
    await sendLater()
    expect(service.whats()).not.toContain('DELETE auth/admin/users/:id')
    expect(sendEmail).toHaveBeenCalledOnce()
  })

  it('sends nothing when such an account cannot be deleted', async () => {
    service.on(
      'POST auth/admin/generate_link',
      made({ email_confirmed_at: null, identities: [{ provider: 'azure' }] }),
    )
    service.on('DELETE auth/admin/users/:id', () => refusal(500, 'unexpected_failure'))
    await ask('sign_in')
    await sendLater()
    expect(sendEmail).not.toHaveBeenCalled()
    expect(logged).toHaveLength(1)
  })

  it('never throws after the answer, and logs the kind of fault only', async () => {
    sendEmail.mockRejectedValue(new Error(`could not reach ${EMAIL}`))
    await ask('sign_in')
    await expect(sendLater()).resolves.toBeUndefined()
    expect(logged).toHaveLength(1)
  })

  it('puts no address of another website into the link', async () => {
    await ask('sign_in', { next: 'https://elsewhere.test/' })
    await sendLater()
    expect(sendEmail.mock.calls[0]?.[2].link).toContain('next=%2Fcustomer')
  })
})

describe('signInWithCode and signInWithLink', () => {
  beforeEach(() => service.on('POST auth/verify', session()))

  it('takes a code with spaces and says whether the account was there before', async () => {
    const { signInWithCode } = await load()
    expect(await signInWithCode({ email: EMAIL, code: '1234 5678', stay: false })).toEqual({
      ok: true,
      access: 'customer',
      hadAccount: false,
    })
    expect(service.bodies('POST auth/verify')[0]).toMatchObject({ email: EMAIL, token: CODE, type: 'email' })
    expect(service.bodies('POST rpc/sign_in_gate')[0]).toMatchObject({ p_kind: 'code' })

    service.on('GET customers', [{ id: PERSON }])
    expect(await signInWithCode({ email: EMAIL, code: CODE, stay: false })).toMatchObject({
      hadAccount: true,
    })
  })

  it('calls a wrong or old code wrong, and counts it', async () => {
    service.on('POST auth/verify', () => refusal(403, 'otp_expired'))
    const { signInWithCode } = await load()
    expect(await signInWithCode({ email: EMAIL, code: CODE, stay: false })).toEqual({
      ok: false,
      reason: 'wrong',
    })
    expect(results()).toEqual(['wrong'])
  })

  it('asks nobody about a code that cannot be one', async () => {
    const { signInWithCode } = await load()
    expect(await signInWithCode({ email: EMAIL, code: '123', stay: false })).toEqual({
      ok: false,
      reason: 'wrong',
    })
    expect(service.calls).toHaveLength(0)
  })

  it('signs in with a link, and calls an old one old', async () => {
    const { signInWithLink } = await load()
    const { keepLink, openedLink } = await import('@/lib/auth/email-link')
    const open = () => {
      const kept = keepLink(new URL(`http://localhost:3000/auth/confirm?token=${LINK}`))
      cookies.brought.set(kept?.name ?? '', kept?.value ?? '')
    }
    open()
    expect(await signInWithLink({ stay: false, link: (await openedLink())?.link ?? '' })).toEqual({
      ok: true,
      access: 'customer',
    })
    expect(service.bodies('POST auth/verify')[0]).toMatchObject({ token_hash: LINK, type: 'email' })
    expect(service.bodies('POST rpc/sign_in_gate')[0]).toMatchObject({ p_kind: 'link', p_address_hash: null })

    service.on('POST auth/verify', () => refusal(403, 'otp_expired'))
    open()
    expect(await signInWithLink({ stay: false, link: (await openedLink())?.link ?? '' })).toEqual({
      ok: false,
      reason: 'old_link',
    })
  })
})

describe('app codes', () => {
  const apps = [{ factor_id: PHONE }, { factor_id: TABLET }]
  let accepts: string
  let used: Set<string>

  beforeEach(() => {
    signedIn({ amr: [{ method: 'password', timestamp: 1 }] })
    accepts = PHONE
    used = new Set()
    service.on('POST rpc/my_access', 'admin_code')
    service.on('GET admin_apps', apps)
    service.on('POST auth/factors/:id/challenge', { id: 'challenge', type: 'totp', expires_at: 1 })
    service.on('POST auth/factors/:id/verify', ({ url }) =>
      url.pathname.includes(accepts)
        ? Response.json(session({ aal: 'aal2' }))
        : refusal(422, 'mfa_verification_failed'),
    )
    // As the database does it.
    service.on('POST rpc/use_app_code', ({ body }) => {
      const code = `${String(body.p_factor)} ${String(body.p_code_hash)}`
      const fresh = !used.has(code)
      used.add(code)
      return Response.json(fresh)
    })
    service.on('POST rpc/register_admin_session', () => {
      service.on('POST rpc/my_access', 'admin')
      return Response.json(true)
    })
    service.on('POST rpc/record_fresh_code', true)
  })

  it('checks the code, uses it up, registers the session, and only then lets the admin in', async () => {
    const { verifyAppCode } = await load()
    expect(await verifyAppCode({ code: '123 456', purpose: 'sign_in' })).toEqual({
      ok: true,
      access: 'admin',
    })
    const order = service.whats().filter((what) => /gate|verify|use_app|register|result/.test(what))
    expect(order).toEqual([
      'POST rpc/sign_in_gate',
      'POST auth/factors/:id/verify',
      'POST rpc/use_app_code',
      'POST rpc/sign_in_result',
      'POST rpc/register_admin_session',
    ])
    expect(service.bodies('POST rpc/sign_in_gate')[0]).toMatchObject({
      p_kind: 'app_code',
      p_user_id: PERSON,
      p_address_hash: null,
    })
    expect(service.bodies('POST rpc/register_admin_session')[0]).toEqual({
      p_user: PERSON,
      p_session: SESSION,
      p_factor: PHONE,
    })
    expect(results()).toEqual(['ok'])
    expect(savedSession()).toBeDefined()
  })

  it('finds the other app', async () => {
    accepts = TABLET
    const { verifyAppCode } = await load()
    expect(await verifyAppCode({ code: APP_CODE, purpose: 'sign_in' })).toMatchObject({ ok: true })
    expect(service.bodies('POST rpc/register_admin_session')[0]?.p_factor).toBe(TABLET)
  })

  it('takes the next code of the same app at once, but no code twice, however it is typed', async () => {
    service.on('POST rpc/my_access', 'admin')
    const { verifyAppCode } = await load()
    const change = (code: string) => verifyAppCode({ code, purpose: 'change' })
    expect(await change('123456')).toMatchObject({ ok: true })
    expect(await change('123 456')).toEqual({ ok: false, reason: 'used' })
    expect(await change('654321')).toMatchObject({ ok: true })
  })

  it('gives the database only a keyed hash of the code', async () => {
    const { verifyAppCode } = await load()
    await verifyAppCode({ code: APP_CODE, purpose: 'sign_in' })
    const [body] = service.bodies('POST rpc/use_app_code')
    expect(body).toEqual({ p_factor: PHONE, p_code_hash: expect.stringMatching(/^\\x[0-9a-f]{64}$/) })
    const plain = createHash('sha256').update(APP_CODE).digest('hex')
    expect(body?.p_code_hash).not.toBe(`\\x${plain}`)
  })

  it('counts a code as wrong that the service takes but that was used before', async () => {
    service.on('POST rpc/use_app_code', false)
    const { verifyAppCode } = await load()
    expect(await verifyAppCode({ code: APP_CODE, purpose: 'sign_in' })).toEqual({ ok: false, reason: 'used' })
    expect(results()).toEqual(['wrong'])
    expect(service.whats()).not.toContain('POST rpc/register_admin_session')
  })

  it('counts a wrong code and pauses', async () => {
    accepts = 'neither'
    const { verifyAppCode } = await load()
    expect(await verifyAppCode({ code: APP_CODE, purpose: 'sign_in' })).toEqual({
      ok: false,
      reason: 'wrong',
    })
    expect(results()).toEqual(['wrong'])
    service.on('POST rpc/sign_in_gate', [{ decision: 'paused', event_id: 42 }])
    expect(await verifyAppCode({ code: APP_CODE, purpose: 'sign_in' })).toEqual({
      ok: false,
      reason: 'paused',
    })
  })

  it('does not count a fault of the service as a wrong code', async () => {
    service.on('POST auth/factors/:id/verify', () => refusal(500, 'unexpected_failure'))
    const { verifyAppCode } = await load()
    expect(await verifyAppCode({ code: APP_CODE, purpose: 'sign_in' })).toEqual({ ok: false, reason: 'down' })
    expect(results()).toEqual(['refused'])
  })

  it('begins again with the password when the database does not register the session', async () => {
    service.on('POST rpc/register_admin_session', false)
    const { verifyAppCode } = await load()
    expect(await verifyAppCode({ code: APP_CODE, purpose: 'sign_in' })).toEqual({
      ok: false,
      reason: 'password_first',
    })
    expect(results()).toEqual(['ok'])
  })

  it.each([
    ['sign_in', 'admin_password', 'password_first'],
    ['sign_in', 'customer', 'not_allowed'],
    ['change', 'admin_code', 'password_first'],
    ['change', 'customer', 'not_allowed'],
    ['change', 'none', 'signed_out'],
  ] as const)('refuses a code to %s for somebody at %s', async (purpose, access, reason) => {
    service.on('POST rpc/my_access', access)
    const { verifyAppCode } = await load()
    expect(await verifyAppCode({ code: APP_CODE, purpose })).toEqual({ ok: false, reason })
    expect(service.whats()).not.toContain('POST rpc/sign_in_gate')
  })

  it('records a fresh code for a change and registers nothing', async () => {
    service.on('POST rpc/my_access', 'admin')
    const { verifyAppCode } = await load()
    expect(await verifyAppCode({ code: APP_CODE, purpose: 'change' })).toEqual({ ok: true, access: 'admin' })
    expect(service.bodies('POST rpc/record_fresh_code')).toEqual([{ p_session: SESSION, p_factor: PHONE }])
    expect(service.whats()).not.toContain('POST rpc/register_admin_session')
  })
})

describe('the set-up of an admin', () => {
  const NEW_APP = '00000000-0000-4000-8000-0000000000f9'
  beforeEach(() => {
    signedIn({ amr: [{ method: 'password', timestamp: 1 }] })
    service.on('POST rpc/my_access', 'admin_setup_code')
  })

  it('gives the set-up code to the database, with a limit', async () => {
    service.on('POST rpc/accept_setup_code', () => {
      service.on('POST rpc/my_access', 'admin_apps')
      return Response.json(true)
    })
    const { giveSetupCode } = await load()
    expect(await giveSetupCode('ACDE FGHJ KMNP')).toEqual({ ok: true, access: 'admin_apps' })
    expect(service.bodies('POST rpc/accept_setup_code')[0]).toMatchObject({
      p_user: PERSON,
      p_session: SESSION,
    })
    expect(service.bodies('POST rpc/sign_in_gate')[0]).toMatchObject({ p_kind: 'setup_code' })

    service.on('POST rpc/my_access', 'admin_setup_code')
    service.on('POST rpc/accept_setup_code', false)
    expect(await giveSetupCode('nonsense')).toEqual({ ok: false, reason: 'wrong' })
    expect(results()).toEqual(['ok', 'wrong'])
  })

  // Waiting helps against the pause, but not when the database has ended the code.
  it.each([
    ['ok', true, 'code_ended'],
    ['ok', false, 'wrong'],
    ['paused', true, 'code_ended'],
    ['paused', false, 'paused'],
    // Without an answer nobody claims that it ended.
    ['paused', unreachable, 'paused'],
  ])('with the gate at %s, and %s for a dead code: %s', async (gate, dead, reason) => {
    service.on('POST rpc/sign_in_gate', [{ decision: gate, event_id: 1 }])
    service.on('POST rpc/accept_setup_code', false)
    service.on('POST rpc/setup_code_is_dead', dead)
    const { giveSetupCode } = await load()
    expect(await giveSetupCode('nonsense')).toEqual({ ok: false, reason })
    expect(service.bodies('POST rpc/setup_code_is_dead')[0]).toEqual({ p_user: PERSON })
  })

  describe('adding an app', () => {
    beforeEach(() => {
      service.on('POST rpc/my_access', 'admin_apps')
      service.on(
        'GET auth/user',
        user({ factors: [{ id: TABLET, status: 'unverified', factor_type: 'totp' }] }),
      )
      service.on('DELETE auth/factors/:id', { id: TABLET })
      service.on('POST auth/factors', {
        id: NEW_APP,
        type: 'totp',
        totp: { qr_code: '<svg/>', secret: 'KEY-AS-TEXT', uri: 'otpauth://totp/x' },
      })
      service.on('POST auth/factors/:id/challenge', { id: 'challenge', type: 'totp', expires_at: 1 })
      service.on('POST auth/factors/:id/verify', session({ aal: 'aal2' }))
      service.on('POST rpc/add_admin_app', null)
      service.on('POST rpc/use_app_code', true)
      service.on('POST rpc/register_admin_session', true)
    })

    it('shows the key once and keeps the app it belongs to sealed', async () => {
      const { startApp } = await load()
      expect(await startApp('My phone')).toEqual({
        ok: true,
        qrCode: expect.stringContaining('<svg/>'),
        secret: 'KEY-AS-TEXT',
      })
      const sealed = cookies.written.get('eg-app')
      expect(sealed?.options).toMatchObject({ httpOnly: true, sameSite: 'lax' })
      expect(sealed?.value).not.toContain(NEW_APP)
    })

    it('adds the app of our own page, uses up its code, and goes on', async () => {
      const { startApp, confirmApp } = await load()
      await startApp('My phone')
      expect(await confirmApp(APP_CODE)).toEqual({ ok: true, access: 'admin_apps' })
      expect(service.bodies('POST rpc/add_admin_app')).toEqual([
        { p_user: PERSON, p_session: SESSION, p_factor: NEW_APP, p_name: 'My phone' },
      ])
      const order = service.whats().filter((what) => /factors\/:id\/verify|add_admin|use_app/.test(what))
      expect(order.slice(0, 3)).toEqual([
        'POST auth/factors/:id/verify',
        'POST rpc/add_admin_app',
        'POST rpc/use_app_code',
      ])
      expect(cookies.brought.has('eg-app')).toBe(false)
    })

    it('lets the admin in after the second app, without another code', async () => {
      const { startApp, confirmApp } = await load()
      await startApp('My tablet')
      service.on('POST rpc/add_admin_app', () => {
        service.on('POST rpc/my_access', 'admin_code')
        return Response.json(null)
      })
      service.on('POST rpc/register_admin_session', () => {
        service.on('POST rpc/my_access', 'admin')
        return Response.json(true)
      })
      expect(await confirmApp(APP_CODE)).toEqual({ ok: true, access: 'admin' })
    })

    it('refuses an app that our page did not start, or started in another session', async () => {
      const { startApp, confirmApp } = await load()
      expect(await confirmApp(APP_CODE)).toEqual({ ok: false, reason: 'start_again' })

      await startApp('My phone')
      const sealed = cookies.brought.get('eg-app')!
      cookies.brought.set('eg-app', `${sealed.slice(0, -2)}AA`)
      expect(await confirmApp(APP_CODE)).toEqual({ ok: false, reason: 'start_again' })

      cookies.brought.set('eg-app', sealed)
      signedIn({ session_id: uuid() })
      expect(await confirmApp(APP_CODE)).toEqual({ ok: false, reason: 'start_again' })
      expect(service.whats()).not.toContain('POST rpc/add_admin_app')
    })

    it('removes the app again when the database refuses it', async () => {
      service.on('POST rpc/my_access', 'admin')
      const { startApp, confirmApp } = await load()
      await startApp('My phone')
      const before = service.whats().filter((what) => what === 'DELETE auth/factors/:id').length
      service.on('POST rpc/add_admin_app', () =>
        Response.json({ code: '42501', message: EMAIL }, { status: 403 }),
      )
      expect(await confirmApp(APP_CODE)).toEqual({ ok: false, reason: 'fresh_code_needed' })
      expect(service.whats().filter((what) => what === 'DELETE auth/factors/:id')).toHaveLength(before + 1)
      expect(results()).toEqual(['refused'])
    })

    it('starts no app for a customer', async () => {
      service.on('POST rpc/my_access', 'customer')
      const { startApp } = await load()
      expect(await startApp('My phone')).toEqual({ ok: false, reason: 'not_allowed' })
      expect(service.whats()).not.toContain('POST auth/factors')
    })
  })
})

describe('setPassword', () => {
  const byCode = (age = 0) =>
    signedIn({ amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) - age }] })
  const row = (fields = {}) =>
    service.on('GET customers', [
      { id: PERSON, password_set_at: '2027-01-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z', ...fields },
    ])

  beforeEach(() => {
    byCode()
    row()
    service.on('PUT auth/user', user())
  })

  it('sets it with the token of the person, after a code', async () => {
    const { setPassword } = await load()
    expect(await setPassword({ password: PASSWORD })).toEqual({ ok: true })
    const call = service.calls.find(({ what }) => what === 'PUT auth/user')
    expect(call?.headers.get('authorization')).toMatch(/^Bearer eyJ/)
    expect(service.whats().filter((what) => what.includes('auth/admin/users'))).toEqual([])
    expect(service.bodies('POST rpc/sign_in_gate')[0]).toMatchObject({ p_kind: 'password_set' })
    expect(results()).toEqual(['ok'])
  })

  // A trigger in the database does both (password_is_told). Twice would be two emails.
  it('leaves the date and the email about it to the database', async () => {
    const { setPassword } = await load()
    for (const fields of [{}, { password_set_at: null }]) {
      row(fields)
      expect(await setPassword({ password: PASSWORD })).toEqual({ ok: true })
    }
    expect(service.whats()).not.toContain('PATCH customers')
    expect(service.whats()).not.toContain('POST rpc/enqueue_job')
  })

  it.each([
    ['short', 'short one'],
    ['common', 'password1234'],
    ['address', 'person-example'],
  ])('refuses one that is %s before anything is asked', async (reason, password) => {
    const { setPassword } = await load()
    expect(await setPassword({ password })).toEqual({ ok: false, reason })
    expect(service.whats()).not.toContain('PUT auth/user')
  })

  it('asks for the current one when no code was given lately', async () => {
    byCode(16 * 60)
    const { setPassword } = await load()
    expect(await setPassword({ password: PASSWORD })).toEqual({ ok: false, reason: 'current_needed' })
    row({ password_set_at: null })
    expect(await setPassword({ password: PASSWORD })).toEqual({ ok: false, reason: 'code_needed' })
    expect(service.whats()).not.toContain('PUT auth/user')
  })

  // The service does not look at it in a session that an emailed code opened.
  it('checks the current one itself, with the limit for passwords, and ends the session that makes', async () => {
    byCode(16 * 60)
    service.on('POST auth/token?password', session())
    const { setPassword } = await load()
    expect(await setPassword({ password: PASSWORD, current: 'the old password' })).toEqual({ ok: true })
    expect(service.bodies('POST rpc/sign_in_gate').map((body) => body.p_kind)).toEqual([
      'password',
      'password_set',
    ])
    expect(results()).toEqual(['refused', 'ok'])
    expect(service.whats()).toContain('POST auth/logout')

    service.on('POST auth/token?password', () => refusal(400, 'invalid_credentials'))
    expect(await setPassword({ password: PASSWORD, current: 'not the old one' })).toEqual({
      ok: false,
      reason: 'wrong',
    })
    expect(service.bodies('PUT auth/user')).toHaveLength(1)
  })

  it('asks an admin for the app code first, whatever the session', async () => {
    service.on('GET admin_apps', [{ factor_id: PHONE }])
    const { setPassword } = await load()
    expect(await setPassword({ password: PASSWORD })).toEqual({ ok: false, reason: 'app_code_needed' })
    expect(service.whats()).not.toContain('PUT auth/user')

    service.on('POST auth/factors/:id/challenge', { id: 'challenge', type: 'totp', expires_at: 1 })
    service.on('POST auth/factors/:id/verify', session({ aal: 'aal2' }))
    service.on('POST rpc/use_app_code', true)
    expect(await setPassword({ password: PASSWORD, appCode: APP_CODE })).toEqual({ ok: true })
    const order = service.whats().filter((what) => /verify|PUT/.test(what))
    expect(order).toEqual(['POST auth/factors/:id/verify', 'PUT auth/user'])
    expect(service.whats()).not.toContain('POST rpc/register_admin_session')
  })

  it('tells a wrong app code from a wrong password', async () => {
    service.on('GET admin_apps', [{ factor_id: PHONE }])
    service.on('POST auth/factors/:id/challenge', { id: 'challenge', type: 'totp', expires_at: 1 })
    service.on('POST auth/factors/:id/verify', () => refusal(422, 'mfa_verification_failed'))
    service.on('POST auth/token?password', session())
    const { setPassword } = await load()
    const input = { password: PASSWORD, current: 'the one before', appCode: APP_CODE }
    expect(await setPassword(input)).toEqual({ ok: false, reason: 'wrong_app_code' })
    service.on('POST auth/token?password', () => refusal(400, 'invalid_credentials'))
    expect(await setPassword(input)).toEqual({ ok: false, reason: 'wrong' })
  })

  it.each([
    [422, 'same_password', 'same'],
    [422, 'weak_password', 'common'],
    [401, 'insufficient_aal', 'app_code_needed'],
    [500, 'unexpected_failure', 'down'],
  ])('turns %i %s into a reason', async (status, code, reason) => {
    service.on('PUT auth/user', () => refusal(status, code))
    const { setPassword } = await load()
    expect(await setPassword({ password: PASSWORD })).toEqual({ ok: false, reason })
    expect(results()).toEqual(['refused'])
  })

  it('needs somebody signed in', async () => {
    cookies.brought.clear()
    const { setPassword } = await load()
    expect(await setPassword({ password: PASSWORD })).toEqual({ ok: false, reason: 'signed_out' })
  })
})

describe('providers', () => {
  const back = (fields = {}) => {
    service.on(
      'POST auth/token?pkce',
      session({}, 3600, user({ created_at: new Date().toISOString(), ...fields })),
    )
  }
  const microsoft = (edov: unknown) => [
    { provider: 'azure', identity_data: { custom_claims: edov === undefined ? {} : { xms_edov: edov } } },
  ]

  it('sends the browser to the provider and keeps the place to return to on our side', async () => {
    const { startProvider, finishProvider } = await load()
    const started = await startProvider('azure', { next: '/contact', stay: true })
    if (!started.ok) throw new Error('not started')
    const url = new URL(started.url)
    expect(url.origin + url.pathname).toBe(`${SERVICE_URL}/auth/v1/authorize`)
    expect(url.searchParams.get('redirect_to')).toBe('http://localhost:3000/auth/callback')
    expect(url.searchParams.get('code_challenge_method')).toBe('s256')
    expect(service.calls).toHaveLength(0)

    back({ identities: microsoft(true) })
    expect(await finishProvider({ code: 'auth-code' })).toEqual({
      ok: true,
      access: 'customer',
      next: '/contact',
    })
    expect(service.bodies('POST rpc/sign_in_gate')[0]).toMatchObject({ p_kind: 'azure' })
    expect(savedSession()?.options.maxAge).toBeGreaterThan(0)
    expect(cookies.brought.has('eg-provider')).toBe(false)
  })

  it('offers only what is set up', async () => {
    stubEnvironment({ AUTH_PROVIDERS: 'google' })
    const { startProvider } = await load()
    expect(await startProvider('azure', { next: '/', stay: false })).toEqual({
      ok: false,
      reason: 'not_offered',
    })
  })

  it.each([[undefined], [false], ['0'], ['false'], [1]])(
    'refuses a Microsoft address whose proof is %j and removes the new account',
    async (edov) => {
      const { startProvider, finishProvider } = await load()
      await startProvider('azure', { next: '/', stay: false })
      back({ identities: microsoft(edov) })
      service.on('DELETE auth/admin/users/:id', {})
      expect(await finishProvider({ code: 'auth-code' })).toEqual({
        ok: false,
        reason: 'unconfirmed',
        next: '/',
      })
      expect(service.whats()).toContain('DELETE auth/admin/users/:id')
      expect(savedSession()).toBeUndefined()
      expect(results()).toEqual(['refused'])
    },
  )

  // The cookie only says with whom it began. Somebody can go on to the other provider by hand.
  const google = { provider: 'google', identity_data: {} }
  it.each([
    ['google', 'only Microsoft', microsoft(true), false],
    ['google', 'Google, and Microsoft without proof', [google, ...microsoft(undefined)], false],
    ['azure', 'only Google', [google], false],
    ['azure', 'nothing', [], false],
    ['google', 'Google', [google], true],
    ['google', 'Google, and Microsoft with proof', [google, ...microsoft(true)], true],
  ] as const)('started with %s and came back with %s', async (provider, _, identities, ok) => {
    const { startProvider, finishProvider } = await load()
    await startProvider(provider, { next: '/', stay: false })
    back({ identities, created_at: '2026-01-01T00:00:00Z' })
    expect(await finishProvider({ code: 'auth-code' })).toMatchObject(
      ok ? { ok } : { ok, reason: 'unconfirmed' },
    )
    expect(savedSession() !== undefined).toBe(ok)
  })

  it.each([
    ['has another way in', { identities: [...microsoft(undefined), { provider: 'email' }] }],
    ['is older', { identities: microsoft(undefined), created_at: '2026-01-01T00:00:00Z' }],
  ])('never deletes an account that %s, and only ends the session', async (_, fields) => {
    const { startProvider, finishProvider } = await load()
    await startProvider('azure', { next: '/', stay: false })
    back(fields)
    expect(await finishProvider({ code: 'auth-code' })).toEqual({
      ok: false,
      reason: 'unconfirmed',
      next: '/',
    })
    expect(service.whats()).not.toContain('DELETE auth/admin/users/:id')
    expect(service.whats()).toContain('POST auth/logout')
    expect(savedSession()).toBeUndefined()
  })

  it.each([
    [{ error: 'access_denied' }, 'cancelled'],
    [{ error: 'access_denied', errorCode: 'provider_email_needs_verification' }, 'unconfirmed'],
    // An account that is shut, and an address that another account holds. Nobody cancelled.
    [{ error: 'access_denied', errorCode: 'user_banned' }, 'start_again'],
    [{ error: 'access_denied', errorCode: 'email_exists' }, 'start_again'],
    // The two answers after the database refused the identity (migration proven_provider_identities): a new one,
    // and one that is known. Seen at v2.200.0 of the service.
    [
      {
        error: 'server_error',
        errorCode: 'unexpected_failure',
        errorDescription: 'Error creating identity',
      },
      'unconfirmed',
    ],
    [{ error: 'server_error', errorDescription: 'the provider did not confirm this address' }, 'unconfirmed'],
    [
      {
        error: 'server_error',
        errorCode: 'unexpected_failure',
        errorDescription: 'Error getting user email from external provider',
      },
      'unconfirmed',
    ],
    [{ error: 'server_error', errorCode: 'unexpected_failure' }, 'down'],
    [{ error: 'server_error', errorDescription: 'Error creating flow state' }, 'down'],
    [{}, 'start_again'],
  ])('comes back with %j as %s', async (answer, reason) => {
    const { startProvider, finishProvider } = await load()
    await startProvider('azure', { next: '/contact', stay: false })
    expect(await finishProvider(answer)).toEqual({ ok: false, reason, next: '/contact' })
  })

  // Otherwise nobody notices when the service stores the proof in another form and everybody is refused.
  it.each([
    ['Error creating identity', 1],
    ['the provider did not confirm this address', 0],
    ['Error getting user email from external provider', 0],
  ])('writes "%s" into the log %i times', async (errorDescription, times) => {
    const { startProvider, finishProvider } = await load()
    await startProvider('azure', { next: '/', stay: false })
    await finishProvider({ error: 'server_error', errorCode: 'unexpected_failure', errorDescription })
    expect(logged).toEqual(
      Array(times).fill(['Sign-in: storing the identity of a provider failed (unexpected_failure)']),
    )
  })

  it('takes no answer that this browser did not ask for', async () => {
    const { finishProvider } = await load()
    expect(await finishProvider({ code: 'auth-code' })).toEqual({
      ok: false,
      reason: 'start_again',
      next: null,
    })
    expect(service.calls).toHaveLength(0)
  })
})

describe('signOut', () => {
  beforeEach(() => signedIn())

  it('ends this session only, also when the service is down', async () => {
    const { signOut } = await load()
    expect(await signOut('this')).toEqual({ ok: true })
    // Whom the last email went to is not for the next person at this computer.
    expect(cookies.written.get('eg-address')?.options.maxAge).toBe(0)
    // Nor is what just happened in this account.
    expect(cookies.written.get('eg-note')?.options.maxAge).toBe(0)
    expect(service.calls.find(({ what }) => what === 'POST auth/logout')?.url.searchParams.get('scope')).toBe(
      'local',
    )
    expect(savedSession()).toMatchObject({ value: '', options: { maxAge: 0 } })

    signedIn()
    service.on('POST auth/logout', unreachable)
    expect(await signOut('this')).toEqual({ ok: true })
    expect(cookies.brought.has(SESSION_COOKIE)).toBe(false)
  })

  it('ends the others, keeps this one, and keeps the mark of this browser', async () => {
    cookies.brought.set('eg-browser', Buffer.alloc(32, 7).toString('base64url'))
    const { signOut } = await load()
    expect(await signOut('others')).toEqual({ ok: true })
    expect(service.calls.find(({ what }) => what === 'POST auth/logout')?.url.searchParams.get('scope')).toBe(
      'others',
    )
    expect(service.bodies('POST rpc/sign_in_result')[0]).toMatchObject({
      p_result: 'ok',
      p_mark_hash: expect.stringMatching(/^\\x/),
    })
    expect(cookies.brought.has(SESSION_COOKIE)).toBe(true)
  })

  it('says so when the others could not be signed out', async () => {
    service.on('POST auth/logout', unreachable)
    const { signOut } = await load()
    expect(await signOut('others')).toEqual({ ok: false, reason: 'down' })
    expect(results()).toEqual(['refused'])
  })
})

describe('a session that has run out', () => {
  const old = () => cookies.brought.set(SESSION_COOKIE, sessionCookie(session({}, -60)).value)

  it('is renewed once and keeps the choice of "Stay signed in"', async () => {
    old()
    cookies.brought.set('eg-stay', '1')
    service.on('POST auth/token?refresh_token', session())
    const { signOut } = await load()
    await signOut('others')
    expect(service.whats().filter((what) => what.includes('refresh_token'))).toHaveLength(1)
    expect(savedSession()?.options).toMatchObject({ httpOnly: true, maxAge: expect.any(Number) })
    expect(readCookie(savedSession()!.value).access_token).toMatch(/^eyJ/)
  })

  it('stays in the browser while the service is down', async () => {
    old()
    service.on('POST auth/token?refresh_token', unreachable)
    const { signOut } = await load()
    expect(await signOut('others')).toEqual({ ok: false, reason: 'down' })
    expect(service.whats().filter((what) => what.includes('refresh_token'))).toHaveLength(1)
    expect(cookies.brought.has(SESSION_COOKIE)).toBe(true)
  })
})

describe('removing an own app', () => {
  const input = { factorId: PHONE, appCode: APP_CODE }
  let gone: boolean
  beforeEach(() => {
    signedIn()
    gone = false
    service.on('POST rpc/my_access', () => Response.json(gone ? 'none' : 'admin'))
    service.on('GET admin_apps', [{ factor_id: PHONE }, { factor_id: TABLET }])
    service.on('POST auth/factors/:id/challenge', { id: 'challenge', type: 'totp', expires_at: 1 })
    service.on('POST auth/factors/:id/verify', session({ aal: 'aal2' }))
    service.on('POST rpc/use_app_code', true)
    service.on('POST rpc/record_fresh_code', true)
    service.on('POST rpc/remove_admin_app', () => new Response(null, { status: 204 }))
  })

  it('takes one fresh code for one change, and only then removes it', async () => {
    const { removeApp } = await load()
    expect(await removeApp(input)).toEqual({ ok: true, signedOut: false })
    const order = service.whats().filter((what) => /gate|use_app|result|fresh|remove/.test(what))
    expect(order).toEqual([
      'POST rpc/sign_in_gate',
      'POST rpc/use_app_code',
      'POST rpc/sign_in_result',
      'POST rpc/record_fresh_code',
      'POST rpc/remove_admin_app',
    ])
    expect(service.bodies('POST rpc/remove_admin_app')).toEqual([
      { p_user: PERSON, p_session: SESSION, p_factor: PHONE },
    ])
    expect(savedSession()).toBeDefined()
  })

  it('forgets the session in this browser when it ended with the app', async () => {
    service.on('POST rpc/remove_admin_app', () => {
      gone = true
      return new Response(null, { status: 204 })
    })
    const { removeApp } = await load()
    expect(await removeApp(input)).toEqual({ ok: true, signedOut: true })
    expect(cookies.brought.has(SESSION_COOKIE)).toBe(false)
  })

  it('says that it is removed, also when nobody answers afterwards', async () => {
    service.on('POST rpc/remove_admin_app', () => {
      service.on('POST rpc/my_access', unreachable)
      return new Response(null, { status: 204 })
    })
    const { removeApp } = await load()
    expect(await removeApp(input)).toEqual({ ok: true, signedOut: false })
  })

  it.each([
    [
      'an app of somebody else or of nobody',
      { factorId: '00000000-0000-4000-8000-0000000000e1' },
      'not_allowed',
    ],
    ['what is no id', { factorId: "x' or true" }, 'not_allowed'],
  ])('refuses %s before it looks at the code', async (_, fields, reason) => {
    const { removeApp } = await load()
    expect(await removeApp({ ...input, ...fields })).toEqual({ ok: false, reason })
    expect(service.whats()).not.toContain('POST rpc/sign_in_gate')
    expect(service.whats()).not.toContain('POST rpc/remove_admin_app')
  })

  it('keeps the last app, without using up a code', async () => {
    service.on('GET admin_apps', [{ factor_id: PHONE }])
    const { removeApp } = await load()
    expect(await removeApp(input)).toEqual({ ok: false, reason: 'last_app' })
    expect(service.whats()).not.toContain('POST rpc/sign_in_gate')
  })

  it.each([
    ['customer', 'not_allowed'],
    ['admin_apps', 'password_first'],
    ['admin_code', 'password_first'],
    ['none', 'signed_out'],
  ])('is not for somebody who stands at %s', async (access, reason) => {
    service.on('POST rpc/my_access', access)
    const { removeApp } = await load()
    expect(await removeApp(input)).toEqual({ ok: false, reason })
    expect(service.whats()).not.toContain('POST rpc/remove_admin_app')
  })

  it.each([
    [
      'wrong',
      () => service.on('POST auth/factors/:id/verify', () => refusal(422, 'mfa_verification_failed')),
    ],
    ['used', () => service.on('POST rpc/use_app_code', false)],
    ['paused', () => service.on('POST rpc/sign_in_gate', [{ decision: 'paused', event_id: 41 }])],
    ['down', () => service.on('POST rpc/sign_in_result', () => refusal(500, 'XX000'))],
    ['password_first', () => service.on('POST rpc/record_fresh_code', false)],
  ])('removes nothing when the code is %s', async (reason, prepare) => {
    prepare()
    const { removeApp } = await load()
    expect(await removeApp(input)).toEqual({ ok: false, reason })
    expect(service.whats()).not.toContain('POST rpc/remove_admin_app')
  })

  // Another window can have been faster.
  it.each([
    ['P0002', 'not_allowed'],
    ['55000', 'last_app'],
    ['42501', 'password_first'],
    ['XX000', 'down'],
  ])('turns the refusal %s of the database into %s', async (code, reason) => {
    service.on('POST rpc/remove_admin_app', () => Response.json({ code, message: EMAIL }, { status: 400 }))
    const { removeApp } = await load()
    expect(await removeApp(input)).toEqual({ ok: false, reason })
  })
})

describe('a service that hangs', () => {
  const down = { ok: false, reason: 'down' }
  const tries = (what: string) => service.whats().filter((name) => name === what).length

  it.each([
    ['hangs', frozen],
    ['cannot be reached', unreachable],
    ['is starting', () => new Response('{}', { status: 503, headers: { 'retry-after': '1' } })],
  ])('reading a table that %s is tried once and given up', async (_, answer) => {
    fastLimits()
    service.on('GET customers', answer)
    const { signInWithPassword, signInWithCode } = await load()
    expect(
      await signInWithPassword({
        email: EMAIL,
        password: PASSWORD,
        stay: false,
        checkedForRobots: false,
      }),
    ).toEqual(down)
    expect(tries('GET customers')).toBe(1)
    expect(await signInWithCode({ email: EMAIL, code: '12345678', stay: false })).toEqual(down)
    expect(tries('GET customers')).toBe(2)
  })

  it('does not hold up app codes and passwords either', async () => {
    fastLimits()
    signedIn({ amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }] })
    service.on('POST rpc/my_access', 'admin_code')
    service.on('GET admin_apps', frozen)
    const { verifyAppCode, setPassword } = await load()
    expect(await verifyAppCode({ code: APP_CODE, purpose: 'sign_in' })).toEqual(down)
    expect(await setPassword({ password: PASSWORD })).toEqual(down)
    expect(tries('GET admin_apps')).toBe(2)
    service.on('GET customers', frozen)
    expect(await setPassword({ password: PASSWORD })).toEqual(down)
  })
})

describe('a password that is set', () => {
  beforeEach(() => {
    signedIn({ amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }] })
    service.on('GET customers', [
      { password_set_at: '2026-01-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z' },
    ])
    service.on('PUT auth/user', user())
  })

  it('is set, also when only the try cannot be closed', async () => {
    fastLimits()
    for (const answer of [unreachable, () => refusal(500, 'XX000')]) {
      service.on('POST rpc/sign_in_result', answer)
      const { setPassword } = await load()
      expect(await setPassword({ password: PASSWORD })).toEqual({ ok: true })
    }
    const lines = vi.mocked(console.error).mock.calls.flat().join(' ')
    expect(lines).toContain('sign_in_result')
    expect(lines).not.toContain(EMAIL)
    expect(lines).not.toContain(PERSON)
  })

  it('gives this browser its mark again with a second try', async () => {
    let first = true
    service.on('POST rpc/sign_in_result', () => {
      if (!first) return Response.json(false)
      first = false
      return refusal(500, 'XX000')
    })
    const { setPassword } = await load()
    expect(await setPassword({ password: PASSWORD })).toEqual({ ok: true })
    const closings = service.bodies('POST rpc/sign_in_result')
    expect(closings).toHaveLength(2)
    expect(closings[1]).toEqual(closings[0])
    expect(closings[0]).toMatchObject({ p_result: 'ok', p_user_id: PERSON })
  })

  it('is not called set when the service gives no answer', async () => {
    service.on('PUT auth/user', () => refusal(500, 'unexpected_failure'))
    const { setPassword } = await load()
    expect(await setPassword({ password: PASSWORD })).toEqual({ ok: false, reason: 'down' })
    expect(results()).toEqual(['refused'])
  })
})

describe('an app code whose try cannot be closed', () => {
  it.each([
    ['sign_in', 'admin_code', 'POST rpc/register_admin_session'],
    ['change', 'admin', 'POST rpc/record_fresh_code'],
  ] as const)('leaves nothing open for %s', async (purpose, access, opens) => {
    signedIn()
    service.on('POST rpc/my_access', access)
    service.on('GET admin_apps', [{ factor_id: PHONE }])
    service.on('POST auth/factors/:id/challenge', { id: 'challenge', type: 'totp', expires_at: 1 })
    service.on('POST auth/factors/:id/verify', session({ aal: 'aal2' }))
    service.on('POST rpc/use_app_code', true)
    service.on(opens, true)
    service.on('POST rpc/sign_in_result', () => refusal(500, 'XX000'))
    const { verifyAppCode } = await load()
    expect(await verifyAppCode({ code: APP_CODE, purpose })).toEqual({ ok: false, reason: 'down' })
    expect(service.whats()).not.toContain(opens)
  })
})

it('gives somebody who is banned the same answer as a wrong password', async () => {
  service.on('POST auth/token?password', () => refusal(400, 'user_banned'))
  const { signInWithPassword } = await load()
  expect(
    await signInWithPassword({
      email: EMAIL,
      password: PASSWORD,
      stay: false,
      checkedForRobots: false,
    }),
  ).toEqual({
    ok: false,
    reason: 'wrong',
  })
  expect(results()).toEqual(['wrong'])
})
