import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EMAIL_KINDS } from '@/emails'
import { fakeDatabase } from './fake-database'

// 006 T022: the runner, the kinds of jobs and the jobs the clock makes (research R10, FR-024, SC-006).
// The emails are really written and sent, to a stand-in for Resend that keeps its promise about keys.

const held = vi.hoisted(() => ({ database: undefined as unknown }))
vi.mock(
  '@/lib/jobs/database',
  () =>
    new Proxy(
      {},
      {
        has: () => true,
        get: (_, name) =>
          name === 'then' ? undefined : (held.database as Record<string | symbol, unknown>)[name],
        getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true }),
      },
    ),
)
vi.mock('@/lib/settings/public-settings', () => ({ readPublicSettings: async () => ({ ok: false }) }))

const person = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const HOUR = 3_600_000

let database: ReturnType<typeof fakeDatabase>
/** What went out: one for each key, as with Resend. */
let outbox: Map<string, { to: string; subject: string; text: string }>
/** What happens to a request, by its number for this key, from 1. */
let trouble: (key: string, attempt: number) => 'none' | 'refused' | 'answer lost'
let requests: Map<string, number>
/** The body that came first with each key, and how often another one followed: Resend refuses that one. */
let bodies: Map<string, string>
let refusedBodies: number
let said: string[]

beforeEach(() => {
  held.database = database = fakeDatabase()
  outbox = new Map()
  requests = new Map()
  bodies = new Map()
  refusedBodies = 0
  trouble = () => 'none'
  said = []
  const env: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'publishable-fake',
    SUPABASE_SECRET_KEY: 'server-fake',
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    AUTH_HASH_KEY: 'hash-fake-'.repeat(4),
    JOBS_SECRET: 'jobs-fake-'.repeat(4),
    RESEND_API_KEY: 're_fake',
    EMAIL_FROM: 'site@example.test',
    MAILPIT_URL: undefined,
  }
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value)
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    const key = new Headers(init.headers).get('Idempotency-Key')!
    const attempt = (requests.get(key) ?? 0) + 1
    requests.set(key, attempt)
    const fate = trouble(key, attempt)
    if (fate === 'refused') return Response.json({ name: 'internal_server_error' }, { status: 500 })
    const body = String(init.body)
    if ((bodies.get(key) ?? body) !== body) {
      refusedBodies++
      return Response.json({ name: 'invalid_idempotent_request', statusCode: 409 }, { status: 409 })
    }
    bodies.set(key, body)
    outbox.set(key, JSON.parse(body) as never)
    if (fate === 'answer lost') throw new Error('the connection ended')
    return Response.json({ id: key })
  })
  vi.spyOn(console, 'error').mockImplementation((...words) => void said.push(words.join(' ')))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const runner = () => import('@/lib/jobs/run')
const add = async (kind: string, payload: Record<string, unknown>, key = `${kind}:1`) =>
  (await database.enqueueJob({ kind, key, payload: payload as never }))!
const row = (id: number) => database.rows.find((one) => one.id === id)!
/** Runs one job of this kind to its first result. */
async function one(kind: string, payload: Record<string, unknown>) {
  const { runJob } = await runner()
  const id = await add(kind, payload)
  const state = await runJob(id)
  return { state, error: row(id).error, email: outbox.get(`${kind}:1`) }
}

describe('100 jobs, every third fails at first (SC-006)', () => {
  it('all are done in the end, and no email goes out twice', async () => {
    const { runDueJobs } = await runner()
    for (let n = 1; n <= 100; n++) {
      database.people.set(person(n), `person-${n}@example.test`)
      await add('welcome', { user_id: person(n) }, `welcome:${n}`)
    }
    // Every ninth goes out at the first try, and only the answer is lost.
    trouble = (key, attempt) => {
      const n = Number(key.split(':')[1])
      if (attempt > 1 || n % 3 !== 0) return 'none'
      return n % 9 === 0 ? 'answer lost' : 'refused'
    }

    expect(await runDueJobs(100)).toEqual({ done: 67, failed: 0, waiting: 33 })
    expect(await runDueJobs(100)).toEqual({ done: 0, failed: 0, waiting: 0 })
    database.now += 60_000
    expect(await runDueJobs(100)).toEqual({ done: 33, failed: 0, waiting: 0 })

    expect(database.rows.every(({ state }) => state === 'done')).toBe(true)
    expect(outbox.size).toBe(100)
    expect(new Set([...outbox.values()].map(({ to }) => to)).size).toBe(100)
    expect([...requests.values()].filter((count) => count === 2)).toHaveLength(33)
  })

  it('a job whose end was not written down runs again, and its email still goes out once', async () => {
    const { runDueJobs } = await runner()
    database.people.set(person(1), 'person-1@example.test')
    database.events.set(7, { at: '2027-01-01T12:00:00Z', device: 'Firefox on Linux' })
    // Its email is not the same the second time: the link in it is sealed anew.
    const id = await add('new_device', { user_id: person(1), event_id: 7 })
    const finish = database.finishJob
    database.finishJob = () => Promise.reject(new Error('down'))
    expect(await runDueJobs(10)).toEqual({ done: 0, failed: 0, waiting: 1 })
    expect(row(id).state).toBe('running')
    database.finishJob = finish
    database.now += 10 * 60_000
    expect(await runDueJobs(10)).toEqual({ done: 1, failed: 0, waiting: 0 })
    expect(requests.get('new_device:1')).toBe(2)
    expect(refusedBodies).toBe(1)
    expect(outbox.size).toBe(1)
  })
})

describe('a run', () => {
  const fill = async (count: number) => {
    for (let n = 1; n <= count; n++) await add('clean_up', {}, `clean_up:${n}`)
  }

  it('takes small batches, one after the other, and no more than the limit', async () => {
    const { runDueJobs } = await runner()
    await fill(12)
    expect(await runDueJobs(11)).toEqual({ done: 11, failed: 0, waiting: 0 })
    expect(Math.max(...database.claims)).toBeLessThanOrEqual(5)
    expect(database.claims.reduce((sum, count) => sum + count)).toBe(11)
    expect(row(12).state).toBe('waiting')
  })

  it('stops when its time is over, without leaving a job in the middle', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'performance'] })
    const { runDueJobs } = await runner()
    await fill(50)
    database.cleanUp = async () => void vi.advanceTimersByTime(20_000)
    const { done } = await runDueJobs(50)
    // The first batch takes 100 seconds, and after 30 no other one begins.
    expect(done).toBe(5)
    expect(database.rows.filter(({ state }) => state === 'running')).toEqual([])
  })

  it('two at once share the jobs', async () => {
    const { runDueJobs } = await runner()
    await fill(20)
    let most = 0
    database.cleanUp = async () => void (most = Math.max(most, ++database.cleaned))
    const [a, b] = await Promise.all([runDueJobs(100), runDueJobs(100)])
    expect(a.done + b.done).toBe(20)
    expect(most).toBe(20)
  })

  it('gives up after the last pause, with the reason', async () => {
    const { runDueJobs } = await runner()
    database.people.set(person(1), 'person-1@example.test')
    const id = await add('welcome', { user_id: person(1) })
    trouble = () => 'refused'
    let failed = 0
    for (let n = 0; n < 8; n++) {
      failed += (await runDueJobs(10)).failed
      database.now += 12 * HOUR
    }
    expect(failed).toBe(1)
    expect(row(id)).toMatchObject({
      state: 'failed',
      error: 'Resend did not answer or had a fault',
      tries: 6,
    })
  })

  it('a fault in one job does not stop the others', async () => {
    const { runDueJobs } = await runner()
    await fill(3)
    let call = 0
    database.cleanUp = async () => {
      if (++call === 2) throw new TypeError('somebody@example.test typed 12345678')
    }
    expect(await runDueJobs(10)).toEqual({ done: 2, failed: 0, waiting: 1 })
    expect(row(2).error).toBe('unexpected fault (TypeError)')
    expect(said.join()).not.toMatch(/@|12345678/)
  })
})

describe('one job', () => {
  it('runs alone, before others that are due', async () => {
    const { runJob } = await runner()
    await add('clean_up', {}, 'clean_up:1')
    const id = await add('clean_up', {}, 'clean_up:2')
    expect(await runJob(id)).toBe('done')
    expect(row(1).state).toBe('waiting')
    // Taken or done already.
    expect(await runJob(id)).toBeNull()
  })

  it.each([
    ['daily_quota_exceeded', 429, 'the emails of today are used up at Resend'],
    ['validation_error', 422, 'Resend refused the address or the sender'],
    ['person_1_example', 400, 'Resend refused the email'],
  ])('keeps why the email was not taken, in our words: %s', async (name, status, words) => {
    database.people.set(person(1), 'person-1@example.test')
    vi.stubGlobal('fetch', async () =>
      Response.json({ name, message: 'person-1@example.test', statusCode: status }, { status }),
    )
    expect(await one('welcome', { user_id: person(1) })).toMatchObject({ state: 'waiting', error: words })
    expect(said.join()).not.toMatch(/person/)
  })

  it('of an unknown kind fails with its own reason', async () => {
    expect(await one('make_coffee', {})).toMatchObject({ state: 'waiting', error: 'unknown kind of job' })
    expect(await one('constructor', {})).toMatchObject({ error: 'unknown kind of job' })
  })

  it('with a payload that does not fit says so, without showing it', async () => {
    const { error } = await one('welcome', { user_id: 'somebody@example.test' })
    expect(error).toBe('the payload does not fit the kind')
  })

  it('for a person who is gone is done without an email', async () => {
    expect(await one('welcome', { user_id: person(9) })).toMatchObject({ state: 'done', error: null })
    expect(requests.size).toBe(0)
  })

  it('says why when nothing can send', async () => {
    vi.resetModules()
    vi.stubEnv('RESEND_API_KEY', undefined)
    database.people.set(person(1), 'person-1@example.test')
    const { error } = await one('welcome', { user_id: person(1) })
    expect(error).toMatch(/^sending email is not set up/)
    vi.resetModules()
  })
})

describe('the kinds', () => {
  const ME = person(1)
  const OTHER = person(2)
  beforeEach(() => {
    database.people.set(ME, 'me@example.test').set(OTHER, 'other@example.test')
    database.events.set(7, { at: '2027-01-01T20:05:00Z', device: 'Firefox on Linux' })
    database.admins = [ME, OTHER]
  })
  const admin = { user_id: ME, about_user_id: OTHER, by: 'server' }

  it.each<[string, Record<string, unknown>, RegExp]>([
    ['password_changed', { user_id: ME }, /password was changed/],
    ['provider_added', { user_id: ME, provider: 'azure' }, /Microsoft/],
    ['welcome', { user_id: ME }, /account is ready/],
    ['new_device', { user_id: ME, event_id: 7 }, /January 1, 2027 at 8:05 PM UTC\nDevice: Firefox on Linux/],
    ['new_device', { user_id: ME, event_id: 8 }, /have not seen before\.\n\nIf it was you/],
    ['pause_notice', { user_id: ME, event_id: 7 }, /wrong password/],
    [
      'pause_notice',
      { user_id: ME, about_user_id: OTHER, event_id: 7 },
      /several times for other@example.test/,
    ],
    ['pause_notice', { user_id: ME, about_user_id: ME, event_id: 7 }, /your admin account/],
    ['admin_added', admin, /other@example.test was added.*the command on the server/],
    ['admin_added', { ...admin, by: ME }, /Added by: me@example.test/],
    ['admin_added', { ...admin, about_user_id: ME, by: OTHER }, /Your account was added/],
    ['admin_removed', { ...admin, by: person(9) }, /Removed by: a person whose account is gone/],
    ['admin_reset', admin, /other@example.test got a new set-up code/],
    ['admin_app_changed', { ...admin, change: 'removed' }, /removed from other@example.test/],
    ['admin_app_changed', admin, /apps of other@example.test were changed/],
    ['setup_code_dead', { user_id: ME, about_user_id: OTHER }, /set-up code of other@example.test/],
    ['email_allowance', { user_id: ME }, /80%/],
    [
      'provider_key_ends',
      { user_id: ME, provider: 'google', ends: '2099-06-01' },
      /Google ends on June 1, 2099/,
    ],
    ['provider_key_ends', { user_id: ME, provider: 'google', ends: '2026-12-01' }, /Google ended on/],
  ])('%s %o', async (kind, payload, words) => {
    const { state, error, email } = await one(kind, payload)
    expect({ state, error }).toEqual({ state: 'done', error: null })
    expect(email).toMatchObject({ to: 'me@example.test' })
    expect(email!.text).toMatch(words)
    expect(database.log).toEqual([[kind, ME, 'sent', `${kind}:1`]])
  })

  it.each<[string, Record<string, unknown>]>([
    ['pause_notice', { user_id: ME, about_user_id: OTHER, event_id: 7 }],
    ['admin_added', admin],
    ['admin_removed', admin],
    ['admin_reset', admin],
    ['admin_reset', { ...admin, about_user_id: ME }],
    ['admin_app_changed', { ...admin, change: 'added' }],
    ['setup_code_dead', { user_id: ME, about_user_id: OTHER }],
    ['email_allowance', { user_id: ME }],
    ['provider_key_ends', { user_id: ME, provider: 'google', ends: '2099-06-01' }],
  ])('%s does not go to somebody who is no admin any more: %o', async (kind, payload) => {
    database.admins = [OTHER]
    expect(await one(kind, payload)).toEqual({ state: 'done', error: null, email: undefined })
    expect(requests.size).toBe(0)
  })

  it.each<[string, Record<string, unknown>]>([
    ['admin_removed', { ...admin, about_user_id: ME }],
    ['pause_notice', { user_id: ME, event_id: 7 }],
    ['password_changed', { user_id: ME }],
    ['provider_added', { user_id: ME, provider: 'google' }],
    ['new_device', { user_id: ME, event_id: 7 }],
    ['welcome', { user_id: ME }],
  ])('%s needs no admin: %o', async (kind, payload) => {
    database.admins = [OTHER]
    expect((await one(kind, payload)).email).toMatchObject({ to: 'me@example.test' })
  })

  it('an admin notice waits when the list of admins does not answer', async () => {
    database.adminIds = () => Promise.reject(new Error('down'))
    expect(await one('email_allowance', { user_id: ME })).toMatchObject({ state: 'waiting' })
    expect(requests.size).toBe(0)
  })

  it.each([
    ['2027-01-01', /Google ends on January 1, 2027/],
    ['2026-12-31', /Google ended on December 31, 2026/],
  ])('a provider key works until the end of its last day: %s', async (ends, words) => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-01-01T23:59:00Z') })
    const { email } = await one('provider_key_ends', { user_id: ME, provider: 'google', ends })
    expect(email!.text).toMatch(words)
  })

  it('email_changed goes to the old address, also when the person is gone', async () => {
    const { state, email } = await one('email_changed', { user_id: person(9), address: 'old@example.test' })
    expect(state).toBe('done')
    expect(email).toMatchObject({ to: 'old@example.test' })
  })

  it('the time is that of the business, once its time zone is known', async () => {
    database.settings['business.timezone'] = 'America/Denver'
    expect((await one('new_device', { user_id: ME, event_id: 7 })).email!.text).toContain('1:05 PM MST')
  })

  it('a wrong time zone does not stop the email', async () => {
    database.settings['business.timezone'] = 'Mars/Base'
    expect((await one('new_device', { user_id: ME, event_id: 7 })).email!.text).toContain('8:05 PM UTC')
  })

  it('the link about a new device says whom to sign out, sealed for seven days', async () => {
    const { unseal } = await import('@/lib/auth/seal')
    const { signOutSchema } = await import('@/lib/jobs/kinds')
    const { email } = await one('new_device', { user_id: ME, event_id: 7 })
    const link = new URL(/http:\S+signed-out-everywhere\S+/.exec(email!.text)![0])
    const open = () =>
      unseal(
        link.searchParams.get('token')!,
        { purpose: 'sign_out_everywhere', schema: signOutSchema },
        'hash-fake-'.repeat(4),
      )
    expect(open()).toEqual({ userId: ME })
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 7 * 24 * HOUR + 1 })
    expect(open()).toBeNull()
  })

  it('every email without a code is a job, and none with a code', async () => {
    const { JOB_KINDS } = await import('@/lib/jobs/kinds')
    const withCode = ['sign_in', 'sign_up', 'account_exists', 'reset']
    expect(Object.keys(JOB_KINDS).toSorted()).toEqual(
      ['clean_up', ...EMAIL_KINDS.filter((kind) => !withCode.includes(kind))].toSorted(),
    )
  })
})

describe('the jobs the clock makes', () => {
  const at = (time: string) => vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(time) })
  const keys = () => database.rows.map(({ key }) => key)
  const tick = async () => (await runner()).makeTimedJobs()

  it('cleans up once an hour', async () => {
    at('2027-01-01T12:00:00Z')
    await tick()
    vi.setSystemTime(Date.parse('2027-01-01T12:55:00Z'))
    await tick()
    vi.setSystemTime(Date.parse('2027-01-01T13:00:00Z'))
    await tick()
    expect(keys()).toEqual(['clean_up:2027-01-01T12', 'clean_up:2027-01-01T13'])
  })

  it('warns every admin of a key that ends within 30 days, once a month', async () => {
    database.admins = [person(1), person(2)]
    database.settings['auth.provider_key_ends'] = { google: '2027-02-10', azure: '2027-08-01' }
    at('2027-01-10T23:59:00Z')
    await tick()
    expect(keys().filter((key) => !key.startsWith('clean_up'))).toEqual([])
    vi.setSystemTime(Date.parse('2027-01-11T00:01:00Z'))
    await tick()
    await tick()
    const first = [1, 2].map((n) => `provider_key_ends:google:2027-02-10:2027-01:${person(n)}`)
    expect(keys().filter((key) => !key.startsWith('clean_up'))).toEqual(first)
    vi.setSystemTime(Date.parse('2027-02-01T00:01:00Z'))
    await tick()
    expect(keys().filter((key) => key.includes(':2027-02:'))).toHaveLength(2)
  })

  it.each([
    [{ myspace: '2027-01-02' }],
    [{ apple: '2027-01-02' }],
    [{ google: '20.1.2027' }],
    [{ google: null, myspace: 'soon' }],
  ])('a wrong entry silences no other provider: %o', async (wrong) => {
    at('2027-01-01T12:00:00Z')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    database.admins = [person(1)]
    database.settings['auth.provider_key_ends'] = { ...wrong, azure: '2027-01-20' }
    await tick()
    expect(keys()).toEqual([
      'clean_up:2027-01-01T12',
      `provider_key_ends:azure:2027-01-20:2027-01:${person(1)}`,
    ])
    expect(log.mock.calls).toEqual([
      ['The setting auth.provider_key_ends has an entry that is no provider with a date'],
    ])
  })

  it.each(['soon', 7, ['2027-01-02']])(
    'a setting that is no list of providers warns nobody: %o',
    async (value) => {
      at('2027-01-01T12:00:00Z')
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      database.admins = [person(1)]
      database.settings['auth.provider_key_ends'] = value
      await tick()
      expect(keys()).toEqual(['clean_up:2027-01-01T12'])
      expect(log).toHaveBeenCalledOnce()
    },
  )

  it('a missing setting is no fault', async () => {
    at('2027-01-01T12:00:00Z')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    database.admins = [person(1)]
    await tick()
    expect(keys()).toEqual(['clean_up:2027-01-01T12'])
    expect(log).not.toHaveBeenCalled()
  })
})
