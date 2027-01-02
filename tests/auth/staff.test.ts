import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cookieStore,
  EMAIL,
  fakeService,
  PERSON,
  refusal,
  session,
  sessionCookie,
  stubEnvironment,
  unreachable,
  user,
  VISITOR,
} from './fake-service'

// What staff do for a customer (006 FR-021), and the link that signs out everywhere (US6 scenario 3).

const request = vi.hoisted(() => ({ cookies: undefined as unknown, later: [] as (() => unknown)[] }))
vi.mock('next/headers', () => ({
  cookies: async () => request.cookies,
  headers: async () => new Headers({ 'x-forwarded-for': VISITOR }),
}))
vi.mock('next/server', () => ({ after: (work: () => unknown) => void request.later.push(work) }))
const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }))
vi.mock('@/lib/email/send', () => ({ sendEmail }))

const CUSTOMER = '00000000-0000-4000-8000-0000000000c1'
const OLD = 'old@example.test'
const NEW = 'new@example.test'
const SET = 'PUT auth/admin/users/:id'
const FINISH = 'POST rpc/change_customer_email'

let service: ReturnType<typeof fakeService>
let cookies: ReturnType<typeof cookieStore>
/** The customers by id, and who is an admin. */
let addresses: Record<string, string>
let admins: string[]
const load = async () => ({
  ...(await import('@/lib/auth/service')),
  ...(await import('@/lib/auth/email-link')),
})
const wrote = () => service.whats().filter((what) => what === SET || what === FINISH)

beforeEach(() => {
  vi.resetModules()
  stubEnvironment()
  service = fakeService()
  cookies = cookieStore()
  const { name, value } = sessionCookie(session())
  cookies.brought.set(name, value)
  request.cookies = cookies
  request.later = []
  addresses = { [CUSTOMER]: OLD, [PERSON]: EMAIL }
  admins = [PERSON]
  sendEmail.mockReset().mockResolvedValue('sent')
  service.on('POST rpc/my_access', 'admin')
  service.on('GET customers', ({ url }) => {
    const [id, email] = ['id', 'email'].map((name) => url.searchParams.get(name)?.replace('eq.', ''))
    return Response.json(
      Object.entries(addresses)
        .filter((row) => (!id || row[0] === id) && (!email || row[1] === email))
        .map((row) => ({ id: row[0], email: row[1] })),
    )
  })
  service.on('GET admin_users', ({ url }) =>
    Response.json(admins.filter((id) => url.search.includes(id)).map((user_id) => ({ user_id }))),
  )
  service.on(SET, ({ body }) => {
    addresses[CUSTOMER] = String(body.email)
    return Response.json(user({ id: CUSTOMER, email: body.email }))
  })
  service.on(FINISH, () => new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', service.fetch)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('staff', () => {
  const both = async (userId = CUSTOMER) => {
    const { sendReset, changeAddress } = await load()
    return [await sendReset({ userId }), await changeAddress({ userId, newEmail: NEW })]
  }

  it.each([
    ['none', 'signed_out'],
    ['customer', 'not_allowed'],
    ['admin_code', 'password_first'],
  ])('is nobody who stands at %s', async (access, reason) => {
    service.on('POST rpc/my_access', access)
    expect(await both()).toEqual(Array(2).fill({ ok: false, reason }))
    expect(sendEmail).not.toHaveBeenCalled()
    expect(request.later).toHaveLength(0)
  })

  it.each([
    ['an admin', PERSON],
    ['nobody', '00000000-0000-4000-8000-0000000000c9'],
    ['what is no id', 'x'],
  ])('can do nothing for %s', async (_, userId) => {
    expect(await both(userId)).toEqual(Array(2).fill({ ok: false, reason: 'not_allowed' }))
    expect(sendEmail).not.toHaveBeenCalled()
    expect(request.later).toHaveLength(0)
  })

  it('sends a reset in the way of the customer, within the limits', async () => {
    const { sendReset } = await load()
    expect(await sendReset({ userId: CUSTOMER })).toEqual({ ok: true, email: OLD })
    expect(service.bodies('POST rpc/email_gate')).toMatchObject([{ p_kind: 'reset', p_strict: false }])
    expect(request.later).toHaveLength(1)

    service.on('POST rpc/email_gate', 'used_up')
    expect(await sendReset({ userId: CUSTOMER })).toEqual({ ok: false, reason: 'used_up' })
  })
})

describe('a new address', () => {
  const ask = async (newEmail = NEW) => (await load()).changeAddress({ userId: CUSTOMER, newEmail })
  /** Opens the link of the newest email in the browser of the customer, and presses. */
  async function press() {
    const { keepLink, openedLink, confirmNewAddress } = await load()
    const kept = keepLink(new URL(sendEmail.mock.lastCall?.[2].link))
    cookies.brought.clear()
    cookies.brought.set(kept?.name ?? '', kept?.value ?? '')
    return confirmNewAddress({ link: (await openedLink())?.link ?? '' })
  }

  it('gets a link, and nothing else happens', async () => {
    expect(await ask(` ${NEW.toUpperCase()} `)).toEqual({ ok: true })
    expect(sendEmail).toHaveBeenCalledExactlyOnceWith(
      'new_address',
      NEW,
      {
        link: expect.stringMatching(
          /^http:\/\/localhost:3000\/auth\/confirm\?token=[\w-]+&kind=new_address$/,
        ),
      },
      { key: expect.stringMatching(/^new_address:[0-9a-f-]{36}$/), userId: CUSTOMER },
    )
    expect(wrote()).toEqual([])
  })

  it.each([
    ['taken', EMAIL],
    ['same', OLD.toUpperCase()],
    ['no_address', 'not an address'],
  ])('is refused as %s', async (reason, newEmail) => {
    expect(await ask(newEmail)).toEqual({ ok: false, reason })
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('is no success when the email did not go out', async () => {
    sendEmail.mockResolvedValue('failed')
    expect(await ask()).toEqual({ ok: false, reason: 'down' })
  })

  it('is set by the press, without signing in, and then the change is finished', async () => {
    await ask()
    expect(await press()).toEqual({ ok: true, email: NEW })
    expect(wrote()).toEqual([SET, FINISH])
    expect(service.bodies(SET)).toEqual([{ email: NEW, email_confirm: true }])
    expect(service.bodies(FINISH)).toEqual([{ p_user: CUSTOMER, p_actor: PERSON, p_old_address: OLD }])
    expect(service.whats()).not.toContain('POST auth/verify')
  })

  it('also fits the longest addresses', async () => {
    const long = (letter: string) =>
      `${letter.repeat(64)}@${`${letter.repeat(61)}.`.repeat(2)}${letter.repeat(52)}.example.test`
    addresses[CUSTOMER] = long('a')
    expect(await ask(long('b'))).toEqual({ ok: true })
    expect(await press()).toEqual({ ok: true, email: long('b') })
  })

  it('is over once it was set, or changed in another way', async () => {
    await ask()
    await press()
    expect(await press()).toEqual({ ok: false, reason: 'old_link' })
    addresses[CUSTOMER] = 'third@example.test'
    expect(await press()).toEqual({ ok: false, reason: 'old_link' })
    expect(wrote()).toHaveLength(2)
  })

  it('is over after an hour', async () => {
    await ask()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 3_600_000)
    expect(await press()).toEqual({ ok: false, reason: 'old_link' })
  })

  it('is not set for somebody who became an admin', async () => {
    await ask()
    admins.push(CUSTOMER)
    expect(await press()).toEqual({ ok: false, reason: 'old_link' })
    expect(wrote()).toEqual([])
  })

  it('is taken when another account got it meanwhile', async () => {
    await ask()
    addresses[PERSON] = NEW
    // So the service answers, and not with email_exists (tried, 2027-01-01).
    service.on(SET, () => refusal(500, 'unexpected_failure'))
    expect(await press()).toEqual({ ok: false, reason: 'taken' })
    expect(wrote()).toEqual([SET])
    // That would end an open link of the other account.
    expect(service.whats()).not.toContain('POST auth/admin/generate_link')
  })

  it('is finished when only the answer of the service was lost', async () => {
    await ask()
    service.on(SET, ({ body }) => {
      addresses[CUSTOMER] = String(body.email)
      return refusal(500, 'unexpected_failure')
    })
    expect(await press()).toEqual({ ok: true, email: NEW })
  })

  it('is not set for staff who are no admin any more', async () => {
    await ask()
    admins = []
    expect(await press()).toEqual({ ok: false, reason: 'old_link' })
    expect(wrote()).toEqual([])
  })

  it('is taken back when the change cannot be finished, so that the link works again', async () => {
    await ask()
    service.on(FINISH, () => refusal(500, 'XX000'))
    expect(await press()).toEqual({ ok: false, reason: 'down' })
    expect(service.bodies(SET).map(({ email }) => email)).toEqual([NEW, OLD])
    service.on(FINISH, () => new Response(null, { status: 204 }))
    expect(await press()).toEqual({ ok: true, email: NEW })
  })

  it('needs the link that the page showed', async () => {
    await ask()
    await press()
    addresses[CUSTOMER] = OLD
    const { confirmNewAddress } = await load()
    expect(await confirmNewAddress({ link: 'another' })).toEqual({ ok: false, reason: 'other_link' })
  })

  it('cannot be had with the link of another email, nor does its link sign in', async () => {
    const { keepLink, openedLink, confirmNewAddress, signInWithLink } = await load()
    const open = async (link: string) => {
      const kept = keepLink(new URL(link))
      cookies.brought.set(kept?.name ?? '', kept?.value ?? '')
      return (await openedLink())?.link ?? ''
    }
    const link = await open('http://localhost:3000/auth/confirm?token=hashed&kind=new_address')
    expect(await confirmNewAddress({ link })).toEqual({ ok: false, reason: 'old_link' })
    await ask()
    const own = await open(sendEmail.mock.lastCall?.[2].link)
    // The page says which address it is about, before the press.
    expect(await openedLink()).toMatchObject({ kind: 'new_address', canSendAgain: false, newEmail: NEW })
    expect(await signInWithLink({ stay: false, link: own })).toEqual({ ok: false, reason: 'old_link' })
    expect(service.whats()).not.toContain('POST rpc/sign_in_gate')
  })
})

describe('signing out everywhere by the link of an email', () => {
  const OUT = 'POST rpc/sign_out_everywhere'
  const token = async () => new URL((await load()).signOutLink(CUSTOMER)).searchParams.get('token') ?? ''
  beforeEach(() => service.on(OUT, () => new Response(null, { status: 204 })))

  it('ends the sessions of that person, again and again, and leaves this browser alone', async () => {
    const { signOutEverywhere } = await load()
    const given = { token: await token() }
    expect(await signOutEverywhere(given)).toEqual({ ok: true })
    expect(await signOutEverywhere(given)).toEqual({ ok: true })
    expect(service.bodies(OUT)).toEqual([{ p_user: CUSTOMER }, { p_user: CUSTOMER }])
    expect(cookies.written.size).toBe(0)
  })

  it('refuses a damaged link and one after seven days', async () => {
    const { signOutEverywhere } = await load()
    const good = await token()
    const old = { ok: false, reason: 'old_link' }
    for (const text of ['', 'damaged', `${good}AAAA`])
      expect(await signOutEverywhere({ token: text })).toEqual(old)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 7 * 86_400_000)
    expect(await signOutEverywhere({ token: good })).toEqual(old)
    expect(service.calls).toHaveLength(0)
  })

  it('says down when nobody answers', async () => {
    service.on(OUT, unreachable)
    expect(await (await load()).signOutEverywhere({ token: await token() })).toEqual({
      ok: false,
      reason: 'down',
    })
  })
})
