import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SAMPLES } from './samples'

// 006 T020: the two ways out, the log, and no second email for one key (research R2, R11).
// The ways out are met at `fetch`; the database and the settings are replaced.

const logEmail = vi.hoisted(() => vi.fn<(...row: unknown[]) => Promise<void>>())
const settings = vi.hoisted(() => vi.fn<() => Promise<unknown>>())
vi.mock('@/lib/jobs/database', () => ({ logEmail }))
vi.mock('@/lib/settings/public-settings', async (original) => ({
  ...(await original<object>()),
  readPublicSettings: settings,
}))
vi.mock('next/cache', () => ({ cacheLife: () => {} }))

const RESEND = 'https://api.resend.com/emails'
const MAILPIT = 'http://127.0.0.1:54324'
const PERSON = '00000000-0000-4000-8000-000000000001'
const TO = 'person@example.test'
const resendKeys = { RESEND_API_KEY: 're_fake', EMAIL_FROM: 'site@example.test' }

const calls: { url: string; headers: Headers; body: Record<string, unknown>; signal: unknown }[] = []
let answer: () => Response | Promise<Response>
let said: string[]

beforeEach(() => {
  vi.resetModules()
  calls.length = 0
  said = []
  logEmail.mockReset().mockResolvedValue()
  settings.mockReset().mockResolvedValue({ ok: false })
  answer = () => Response.json({ id: 'provider-1', ID: 'catcher-1' })
  vi.stubGlobal('fetch', async (url: string | URL, init: RequestInit) => {
    calls.push({
      url: String(url),
      headers: new Headers(init.headers),
      body: JSON.parse(String(init.body)) as Record<string, unknown>,
      signal: init.signal,
    })
    return answer()
  })
  vi.spyOn(console, 'error').mockImplementation((...words) => void said.push(words.join(' ')))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function sender(env: Record<string, string>) {
  const values: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'publishable-fake',
    SUPABASE_SECRET_KEY: 'server-fake',
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    AUTH_HASH_KEY: 'hash-fake-'.repeat(4),
    JOBS_SECRET: 'jobs-fake-'.repeat(4),
    RESEND_API_KEY: undefined,
    EMAIL_FROM: undefined,
    MAILPIT_URL: undefined,
    ...env,
  }
  for (const [key, value] of Object.entries(values)) vi.stubEnv(key, value)
  return (await import('@/lib/email/send')).sendEmail
}
const signIn = SAMPLES.sign_in['']!

it('sends through Resend with the key, both versions and the name of the business', async () => {
  const sendEmail = await sender(resendKeys)
  expect(await sendEmail('sign_in', TO, signIn, { key: 'sign_in:1', userId: PERSON })).toBe('sent')
  expect(calls).toHaveLength(1)
  const { url, headers, body, signal } = calls[0]!
  expect(url).toBe(RESEND)
  expect(headers.get('Idempotency-Key')).toBe('sign_in:1')
  expect(signal).toBeInstanceOf(AbortSignal)
  expect(body).toMatchObject({ from: '"E.G. Sound & Lighting" <site@example.test>', to: TO })
  expect(body.reply_to).toBeUndefined()
  expect(body.html).toContain('<html')
  expect(body.text).toContain('12345678')
  expect(logEmail.mock.calls).toEqual([['sign_in', PERSON, 'sent', 'provider-1']])
})

it('sends into the mail catcher instead, also when Resend is set up', async () => {
  const sendEmail = await sender({ ...resendKeys, MAILPIT_URL: MAILPIT })
  expect(await sendEmail('welcome', TO, {}, { key: 'welcome:1' })).toBe('sent')
  expect(calls.map(({ url }) => url)).toEqual([`${MAILPIT}/api/v1/send`])
  expect(calls[0]!.body).toMatchObject({ To: [{ Email: TO }], Tags: ['welcome'] })
  expect(logEmail.mock.calls).toEqual([['welcome', null, 'sent', 'catcher-1']])
})

it.each<Record<string, string>>([{}, { RESEND_API_KEY: 're_fake' }, { EMAIL_FROM: 'site@example.test' }])(
  'fails loudly when nothing can send: %o',
  async (env) => {
    const sendEmail = await sender(env)
    await expect(sendEmail('welcome', TO, {}, { key: 'welcome:1' })).rejects.toThrow(/MAILPIT_URL/)
    expect(calls).toEqual([])
  },
)

it('answers go to the public email address, and the sender takes the public name', async () => {
  const more = { tagline: '', phone: '+1 555 010 0100', facebook: null, instagram: null }
  settings.mockResolvedValue({
    ok: true,
    settings: { ...more, name: 'A "B"\r\n\\C <x@y>', email: 'hello@example.test' },
  })
  const sendEmail = await sender(resendKeys)
  await sendEmail('welcome', TO, {}, { key: 'welcome:1' })
  expect(calls[0]!.body).toMatchObject({
    reply_to: 'hello@example.test',
    from: '"A B C x@y" <site@example.test>',
  })
  expect(calls[0]!.body.text).toContain('+1 555 010 0100')
})

describe('a sending that fails', () => {
  const refusal = (name: string, statusCode: number) => () =>
    Response.json({ name, statusCode, message: `${TO} is refused` }, { status: statusCode })

  it.each<[string, Record<string, string>, () => Response | Promise<Response>]>([
    ['a refusal of Resend', resendKeys, refusal('daily_quota_exceeded', 429)],
    ['the same key still at work', resendKeys, refusal('concurrent_idempotent_requests', 409)],
    ['no answer of Resend', resendKeys, () => Promise.reject(new Error(`no way to ${TO}`))],
    ['an error of the catcher', { MAILPIT_URL: MAILPIT }, () => new Response(TO, { status: 500 })],
    ['no answer of the catcher', { MAILPIT_URL: MAILPIT }, () => Promise.reject(new Error(TO))],
  ])('%s: says failed, logs it, and names neither the address nor the code', async (_, env, reply) => {
    answer = reply
    const sendEmail = await sender(env)
    expect(await sendEmail('sign_in', TO, signIn, { key: 'sign_in:1', userId: PERSON })).toBe('failed')
    expect(logEmail.mock.calls).toEqual([['sign_in', PERSON, 'failed', null]])
    expect(said).toHaveLength(1)
    expect(said.join()).not.toMatch(/person@|12345678|token/)
  })

  it('a used key with another body means that the email went out before', async () => {
    answer = refusal('invalid_idempotent_request', 409)
    const sendEmail = await sender(resendKeys)
    expect(await sendEmail('welcome', TO, {}, { key: 'welcome:1' })).toBe('sent')
    expect(said).toEqual([expect.stringMatching(/went out before.*welcome/)])
    expect(said.join()).not.toContain('person')
  })

  it('an email that went out stays sent when the log does not answer', async () => {
    logEmail.mockRejectedValue(new Error(TO))
    const sendEmail = await sender(resendKeys)
    expect(await sendEmail('welcome', TO, {}, { key: 'welcome:1' })).toBe('sent')
    expect(said.join()).not.toContain(TO)
  })
})
