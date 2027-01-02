import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cookieStore,
  EMAIL,
  fakeService,
  refusal,
  session,
  stubEnvironment,
  user,
  VISITOR,
} from './fake-service'

// The link of an email (006 US2 scenarios 3 and 4).

const request = vi.hoisted(() => ({ cookies: undefined as unknown, later: [] as (() => unknown)[] }))
vi.mock('next/headers', () => ({
  cookies: async () => request.cookies,
  headers: async () => new Headers({ 'x-forwarded-for': VISITOR }),
}))
vi.mock('next/server', () => ({ after: (work: () => unknown) => void request.later.push(work) }))
const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }))
vi.mock('@/lib/email/send', () => ({ sendEmail }))

const LINK = 'hashed-token-of-the-link'
const GENERATE = 'POST auth/admin/generate_link'
let service: ReturnType<typeof fakeService>
let cookies: ReturnType<typeof cookieStore>
const load = async () => ({
  ...(await import('@/lib/auth/service')),
  ...(await import('@/lib/auth/email-link')),
})
const made = (type: string, confirmed: boolean, more = {}) => ({
  ...user({ email_confirmed_at: confirmed ? '2027-01-01T00:00:00Z' : null, ...more }),
  action_link: 'http://service.test',
  email_otp: `code ${type}`,
  hashed_token: LINK,
  verification_type: type,
  redirect_to: '',
})
const sendLater = async () => {
  for (const work of request.later.splice(0)) await work()
}
/** Sends an email and opens its link, as proxy.ts does. */
async function open(
  kind: 'sign_in' | 'sign_up' | 'reset' = 'sign_in',
  change: (link: URL) => void = () => {},
) {
  const { requestCode, keepLink } = await load()
  await requestCode(kind, { email: EMAIL, next: '/contact', checkedForRobots: true })
  await sendLater()
  const link = new URL(sendEmail.mock.lastCall?.[2].link)
  change(link)
  const kept = keepLink(link)
  if (kept) cookies.brought.set(kept.name, kept.value)
  return link
}

/** What the form of the page that is open now sends along. */
const shown = async () => (await (await load()).openedLink())?.link ?? ''

beforeEach(() => {
  vi.resetModules()
  stubEnvironment()
  service = fakeService()
  cookies = cookieStore()
  request.cookies = cookies
  request.later = []
  sendEmail.mockReset().mockResolvedValue('sent')
  service.on(GENERATE, made('magiclink', true))
  vi.stubGlobal('fetch', service.fetch)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the link', () => {
  it('holds the address where nobody can read it', async () => {
    const { href } = await open()
    const again = new URL(href).searchParams.get('again') ?? ''
    for (const text of [href, decodeURIComponent(href), Buffer.from(again, 'base64url').toString()]) {
      expect(text).not.toContain(EMAIL)
      expect(text).not.toContain(EMAIL.split('@')[0])
    }
  })

  it.each(['sign_in', 'sign_up', 'reset'] as const)('tells its page what it is for (%s)', async (kind) => {
    await open(kind)
    expect(await (await load()).openedLink()).toEqual({
      kind,
      next: '/contact',
      canSendAgain: true,
      link: expect.stringMatching(/^[\w-]{22}$/),
      newEmail: null,
    })
  })

  it('signs in, and is then forgotten', async () => {
    service.on('POST auth/verify', session())
    await open()
    const { signInWithLink, openedLink } = await load()
    expect(await signInWithLink({ stay: false, link: await shown() })).toEqual({
      ok: true,
      access: 'customer',
    })
    expect(service.bodies('POST auth/verify')[0]).toMatchObject({ token_hash: LINK })
    expect(await openedLink()).toBeNull()
  })

  it('is old without a call when there is none', async () => {
    const { signInWithLink, sendNewLink, openedLink } = await load()
    expect(await openedLink()).toBeNull()
    expect(await signInWithLink({ stay: false, link: '' })).toEqual({ ok: false, reason: 'old_link' })
    expect(await sendNewLink({ checkedForRobots: false, link: '' })).toEqual({
      ok: false,
      reason: 'start_again',
    })
    expect(service.calls).toHaveLength(0)
  })

  // Another website can open a link to an account of its own in a second tab.
  it.each([
    ['a link opened after the page', async () => shown()],
    ['a form without one', async () => ''],
  ])('does nothing for %s', async (_, before) => {
    await open()
    const link = await before()
    await open('sign_in', ({ searchParams }) => searchParams.set('token', 'of-a-stranger'))
    const { signInWithLink, sendNewLink } = await load()
    const calls = service.calls.length
    const other = { ok: false, reason: 'other_link' }
    expect(await signInWithLink({ stay: false, link })).toEqual(other)
    expect(await sendNewLink({ checkedForRobots: true, link })).toEqual(other)
    // Nothing is used up or counted, and the page of the newer link still works.
    expect(service.calls).toHaveLength(calls)
    service.on('POST auth/verify', session())
    expect(await signInWithLink({ stay: false, link: await shown() })).toMatchObject({ ok: true })
    expect(service.bodies('POST auth/verify')).toMatchObject([{ token_hash: 'of-a-stranger' }])
  })

  it('sends a new one of the same kind once it is used up', async () => {
    await open('sign_up')
    service.on('POST auth/verify', () => refusal(403, 'otp_expired'))
    const { signInWithLink, sendNewLink } = await load()
    const link = await shown()
    expect(await signInWithLink({ stay: false, link })).toEqual({ ok: false, reason: 'old_link' })
    expect(await sendNewLink({ checkedForRobots: false, link })).toEqual({
      ok: true,
      kind: 'sign_up',
      email: EMAIL,
      next: '/contact',
    })
    // Within the same limits.
    expect(service.bodies('POST rpc/email_gate')[1]).toMatchObject({ p_kind: 'sign_up', p_strict: true })
    await sendLater()
    expect(sendEmail).toHaveBeenCalledTimes(2)
    expect(sendEmail.mock.lastCall?.[1]).toBe(EMAIL)
  })

  it.each(['used_up', 'down'])('says %s when no new one can go out', async (reason) => {
    await open()
    service.on('POST rpc/email_gate', () =>
      reason === 'down' ? refusal(500, 'XX000') : Response.json(reason),
    )
    expect(await (await load()).sendNewLink({ checkedForRobots: false, link: await shown() })).toEqual({
      ok: false,
      reason,
    })
  })

  it('sends nothing for a changed address or after a week, and still says where it led', async () => {
    const plain = { kind: 'sign_in', next: '/contact', canSendAgain: false }
    await open('sign_in', ({ searchParams }) => searchParams.set('again', `A${searchParams.get('again')}`))
    expect(await (await load()).openedLink()).toMatchObject(plain)

    vi.useFakeTimers({ toFake: ['Date'] })
    await open('sign_in', () => vi.setSystemTime(Date.now() + 7 * 86_400_000))
    expect(await (await load()).openedLink()).toMatchObject(plain)
    // Opened in time, but pressed too late.
    await open('sign_in', () => vi.setSystemTime(Date.now() + 7 * 86_400_000 - 1000))
    expect(await (await load()).openedLink()).toMatchObject({ canSendAgain: true })
    vi.setSystemTime(Date.now() + 1000)
    expect(await (await load()).openedLink()).toMatchObject(plain)
    const { sendNewLink } = await load()
    expect(await sendNewLink({ checkedForRobots: true, link: await shown() })).toEqual({
      ok: false,
      reason: 'start_again',
    })
  })

  it('follows no changed kind and no address of another website', async () => {
    await open('sign_in', ({ searchParams }) => {
      searchParams.set('next', 'https://elsewhere.test/')
      searchParams.set('kind', 'admin')
      searchParams.delete('again')
    })
    expect(await (await load()).openedLink()).toMatchObject({
      kind: 'sign_in',
      next: '/customer',
      canSendAgain: false,
    })
  })

  it('takes the place of the one before, also when it is damaged', async () => {
    await open()
    const { keepLink, openedLink } = await load()
    const kept = keepLink(new URL('http://localhost:3000/auth/confirm?token='))
    cookies.brought.set(kept?.name ?? '', kept?.value ?? '')
    expect(await openedLink()).toMatchObject({ canSendAgain: false })
    expect(keepLink(new URL('http://localhost:3000/auth/confirm'))).toBeNull()
  })
})
