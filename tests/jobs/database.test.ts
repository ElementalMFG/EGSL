import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// 006 T022: what jobs ask the database, met at `fetch`.

const PERSON = '00000000-0000-4000-8000-000000000001'
const user = {
  id: PERSON,
  email: 'person@example.test',
  email_confirmed_at: '2027-01-01T00:00:00Z',
}
let requests: { url: URL; body: unknown; signal: unknown }[]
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

it('ends a try with its number, and an absent error is null', async () => {
  answer = () => Response.json('done')
  expect(await (await database()).finishJob(5, 2, null)).toBe('done')
  expect(requests).toMatchObject([{ body: { p_id: 5, p_try: 2, p_error: null } }])
  expect(requests[0]!.url.pathname).toBe('/rest/v1/rpc/finish_job')
  expect(requests[0]!.signal).toBeInstanceOf(AbortSignal)
})

it('claims by number, or one job by its id', async () => {
  answer = () => Response.json([])
  const { claimJobs } = await database()
  await claimJobs(5)
  await claimJobs(1, 7)
  expect(requests.map(({ body }) => body)).toEqual([{ p_limit: 5 }, { p_limit: 1, p_id: 7 }])
})

it('names the error of the database by its code only', async () => {
  answer = () => Response.json({ code: '23514', message: 'person@example.test fails' }, { status: 400 })
  await expect((await database()).logEmail('welcome', PERSON, 'sent', null)).rejects.toThrow(
    /^the database did not answer: log of emails \(23514\)$/,
  )
})

it('reads a setting, or null while there is none', async () => {
  const { setting } = await database()
  answer = () => Response.json([{ value: 'UTC' }])
  expect(await setting('business.timezone')).toBe('UTC')
  answer = () => Response.json([])
  expect(await setting('business.timezone')).toBeNull()
})
