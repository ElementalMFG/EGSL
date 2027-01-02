import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cookieStore, EMAIL, fakeService, refusal, stubEnvironment, user, VISITOR } from './fake-service'

// A newer code ends the older one (006 research R2).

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
const load = () => import('@/lib/auth/service')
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
beforeEach(() => {
  vi.resetModules()
  stubEnvironment()
  service = fakeService()
  request.cookies = cookieStore()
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

describe('an older code', () => {
  const types = () => service.bodies(GENERATE).map(({ type }) => type)
  const ask = async (kind: 'sign_in' | 'sign_up' | 'reset') => {
    await (await load()).requestCode(kind, { email: EMAIL, next: '/', checkedForRobots: true })
    await sendLater()
  }

  // The service keeps the first code of a new address in another place than all later ones.
  it.each(['sign_in', 'sign_up', 'reset'] as const)(
    'of an unconfirmed address ends with the next email (%s)',
    async (kind) => {
      const type = kind === 'reset' ? 'recovery' : 'magiclink'
      service.on(GENERATE, () =>
        Response.json(made(service.bodies(GENERATE).length > 1 ? 'signup' : type, false)),
      )
      await ask(kind)
      expect(types()).toEqual([type, 'signup'])
      // Never the code that replaces it: with that one a password set by a stranger would stay.
      expect(sendEmail.mock.calls.map(([, , { code }]) => code)).toEqual([`code ${type}`])
    },
  )

  it('is not looked for when the address is new or confirmed', async () => {
    await ask('sign_in')
    service.on(GENERATE, made('signup', false))
    await ask('sign_in')
    expect(types()).toEqual(['magiclink', 'magiclink'])
    expect(sendEmail).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['is over when the address was confirmed meanwhile', 'email_exists', 422, 1],
    ['that may still be good stops the new one', 'unexpected_failure', 500, 0],
  ])('%s', async (_, code, status, sent) => {
    service.on(GENERATE, () =>
      service.bodies(GENERATE).length > 1 ? refusal(status, code) : Response.json(made('magiclink', false)),
    )
    await ask('sign_in')
    expect(sendEmail).toHaveBeenCalledTimes(sent)
  })
})
