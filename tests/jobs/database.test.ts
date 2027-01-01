import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// 006 T022: what jobs ask the database, met at `fetch`.

const PERSON = '00000000-0000-4000-8000-000000000001'
const user = {
  id: PERSON,
  email: 'person@example.test',
  email_confirmed_at: '2027-01-01T00:00:00Z',
}
let requests: { method: string; url: URL; body: unknown; signal: unknown }[]
let answer: () => Response | Promise<Response>

beforeEach(() => {
  requests = []
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'publishable-fake',
    SUPABASE_SECRET_KEY: 'server-fake',
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    AUTH_HASH_KEY: 'hash-fake-'.repeat(4),
    JOBS_SECRET: 'jobs-fake-'.repeat(4),
  }
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value)
  vi.stubGlobal('fetch', async (url: string | URL, init: RequestInit) => {
    requests.push({
      method: init.method ?? 'GET',
      url: new URL(url),
      body: init.body ? JSON.parse(String(init.body)) : null,
      signal: init.signal,
    })
    return answer()
  })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})
const database = () => import('@/lib/jobs/database')

describe('the address of a person', () => {
  it.each<[string, () => Response, string | null]>([
    ['confirmed', () => Response.json(user), 'person@example.test'],
    ['not confirmed', () => Response.json({ ...user, email_confirmed_at: null }), null],
    ['softly deleted', () => Response.json({ ...user, deleted_at: '2027-01-01T00:00:00Z' }), null],
    [
      'gone',
      () => Response.json({ code: 404, error_code: 'user_not_found', msg: 'x' }, { status: 404 }),
      null,
    ],
  ])('%s', async (_, reply, address) => {
    answer = reply
    expect(await (await database()).addressOf(PERSON)).toBe(address)
    expect(requests.at(-1)!.signal).toBeInstanceOf(AbortSignal)
  })

  it('is no "gone" while the service does not answer', async () => {
    answer = () => Response.json({ msg: 'person@example.test' }, { status: 500 })
    await expect((await database()).addressOf(PERSON)).rejects.toThrow(
      /^the sign-in service did not answer \(500\)$/,
    )
  })
})

describe('each question, as it goes out', () => {
  const ROW = { id: 7, kind: 'welcome', key: 'welcome:1', payload: {}, tries: 1 }
  type Database = typeof import('@/lib/jobs/database')
  const rpc = (name: string) => `POST /rest/v1/rpc/${name}`

  it.each<[string, (db: Database) => Promise<unknown>, unknown, string, unknown, unknown]>([
    [
      'enqueueJob',
      (db) => db.enqueueJob({ kind: 'welcome', key: 'welcome:1', payload: { user_id: PERSON } }),
      7,
      rpc('enqueue_job'),
      { p_kind: 'welcome', p_key: 'welcome:1', p_payload: { user_id: PERSON } },
      7,
    ],
    ['claimJobs', (db) => db.claimJobs(5), [ROW], rpc('claim_jobs'), { p_limit: 5 }, [ROW]],
    [
      'claimJobs of one',
      (db) => db.claimJobs(1, 7),
      [ROW],
      rpc('claim_jobs'),
      { p_limit: 1, p_id: 7 },
      [ROW],
    ],
    [
      'finishJob',
      (db) => db.finishJob(5, 2, null),
      'done',
      rpc('finish_job'),
      { p_id: 5, p_try: 2, p_error: null },
      'done',
    ],
    [
      'finishJob with an error',
      (db) => db.finishJob(5, 2, 'why'),
      'waiting',
      rpc('finish_job'),
      { p_id: 5, p_try: 2, p_error: 'why' },
      'waiting',
    ],
    [
      'logEmail',
      (db) => db.logEmail('welcome', PERSON, 'sent', 'provider-1'),
      1,
      rpc('log_email'),
      { p_kind: 'welcome', p_user_id: PERSON, p_result: 'sent', p_provider_id: 'provider-1' },
      undefined,
    ],
    [
      'logEmail without a person',
      (db) => db.logEmail('welcome', null, 'failed', null),
      1,
      rpc('log_email'),
      { p_kind: 'welcome', p_user_id: null, p_result: 'failed', p_provider_id: null },
      undefined,
    ],
    ['cleanUp', (db) => db.cleanUp(), null, rpc('clean_up_sign_in'), {}, undefined],
    [
      'signInEvent',
      (db) => db.signInEvent(7),
      [{ at: 'then', device: null }],
      'GET /rest/v1/sign_in_events?select=at,device&id=eq.7',
      null,
      { at: 'then', device: null },
    ],
    [
      'signInEvent that is gone',
      (db) => db.signInEvent(7),
      [],
      'GET /rest/v1/sign_in_events?select=at,device&id=eq.7',
      null,
      null,
    ],
    [
      'adminIds',
      (db) => db.adminIds(),
      [{ user_id: PERSON }],
      'GET /rest/v1/admin_users?select=user_id&order=user_id.asc',
      null,
      [PERSON],
    ],
    [
      'setting',
      (db) => db.setting('business.timezone'),
      [{ value: 'UTC' }],
      'GET /rest/v1/business_settings?select=value&key=eq.business.timezone&status=eq.set',
      null,
      'UTC',
    ],
    [
      'setting that is missing',
      (db) => db.setting('business.timezone'),
      [],
      'GET /rest/v1/business_settings?select=value&key=eq.business.timezone&status=eq.set',
      null,
      null,
    ],
    ['addressOf', (db) => db.addressOf(PERSON), user, `GET /auth/v1/admin/users/${PERSON}`, null, user.email],
  ])('%s', async (_, ask, reply, line, body, result) => {
    answer = () => Response.json(reply)
    expect(await ask(await database())).toEqual(result)
    expect(
      requests.map(({ method, url }) => `${method} ${url.pathname}${decodeURIComponent(url.search)}`),
    ).toEqual([line])
    expect(requests[0]!.body).toEqual(body)
    expect(requests[0]!.signal).toBeInstanceOf(AbortSignal)
  })
})

it('names the error of the database by its code only', async () => {
  answer = () => Response.json({ code: '23514', message: 'person@example.test fails' }, { status: 400 })
  await expect((await database()).logEmail('welcome', PERSON, 'sent', null)).rejects.toThrow(
    /^the database did not answer: log of emails \(23514\)$/,
  )
})
