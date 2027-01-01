import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runTick } from '@/scripts/jobs-tick'

// 006 T022: the door of the runner, and the command that knocks on it.

const makeTimedJobs = vi.hoisted(() => vi.fn<() => Promise<void>>())
const runDueJobs = vi.hoisted(() => vi.fn<(limit: number) => Promise<object>>())
vi.mock('@/lib/jobs/run', () => ({ makeTimedJobs, runDueJobs }))

const SECRET = 'jobs-fake-'.repeat(4)
const SITE = 'http://localhost:3000'
const COUNTS = { done: 2, failed: 0, waiting: 1 }

beforeEach(() => {
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'publishable-fake',
    SUPABASE_SECRET_KEY: 'server-fake',
    NEXT_PUBLIC_SITE_URL: SITE,
    AUTH_HASH_KEY: 'hash-fake-'.repeat(4),
    JOBS_SECRET: SECRET,
  }
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value)
  makeTimedJobs.mockReset().mockResolvedValue()
  runDueJobs.mockReset().mockResolvedValue(COUNTS)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('POST /api/jobs/tick', () => {
  const route = () => import('@/app/api/jobs/tick/route')
  const post = async (authorization?: string) =>
    (await route()).POST(
      new Request(`${SITE}/api/jobs/tick`, {
        method: 'POST',
        headers: authorization === undefined ? {} : { authorization },
      }),
    )

  it.each([
    undefined,
    '',
    'Bearer',
    'Bearer ',
    SECRET,
    `Basic ${SECRET}`,
    `Bearer ${SECRET}x`,
    `Bearer ${SECRET.slice(1)}`,
    `Bearer ${SECRET.toUpperCase()}`,
    'Bearer undefined',
  ])('refuses %o and says nothing', async (authorization) => {
    const response = await post(authorization)
    expect(response.status).toBe(401)
    expect(await response.text()).toBe('')
    expect(makeTimedJobs).not.toHaveBeenCalled()
    expect(runDueJobs).not.toHaveBeenCalled()
  })

  it('runs with the secret, and answers with numbers that nobody keeps', async () => {
    const response = await post(`Bearer ${SECRET}`)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(COUNTS)
    expect(response.headers.get('Cache-Control')).toContain('no-store')
    expect(makeTimedJobs).toHaveBeenCalledBefore(runDueJobs)
  })

  it('runs what is due also when making the timed jobs fails', async () => {
    makeTimedJobs.mockRejectedValue(new Error('somebody@example.test'))
    expect((await post(`Bearer ${SECRET}`)).status).toBe(200)
    expect(vi.mocked(console.error).mock.calls.join()).not.toContain('@')
  })

  it('says only that it failed when the list does not answer', async () => {
    runDueJobs.mockRejectedValue(new Error('somebody@example.test'))
    const response = await post(`Bearer ${SECRET}`)
    expect(response.status).toBe(503)
    expect(await response.text()).toBe('')
  })

  it('has no other method', async () => {
    const methods = Object.keys(await route()).filter((name) => /^[A-Z]+$/.test(name))
    expect(methods).toEqual(['POST'])
  })
})

describe('npm run jobs:tick', () => {
  const lines: string[] = []
  const run = (answer: () => Promise<Response>) => {
    lines.length = 0
    const request = vi.fn<typeof fetch>(answer)
    const say = (line: string) => void lines.push(line)
    return { request, code: runTick({ site: SITE, secret: SECRET, fetch: request, log: say, logError: say }) }
  }

  it('calls the route with the secret and prints the numbers', async () => {
    const { request, code } = run(async () => Response.json(COUNTS))
    expect(await code).toBe(0)
    const [url, init] = request.mock.calls[0]!
    expect(String(url)).toBe(`${SITE}/api/jobs/tick`)
    expect(init).toMatchObject({ method: 'POST', redirect: 'error' })
    expect(new Headers(init!.headers).get('authorization')).toBe(`Bearer ${SECRET}`)
    expect(lines).toEqual(['Done: 2. Failed for good: 0. Tried again later: 1.'])
  })

  it('says clearly that the site is not running', async () => {
    const refused = new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } })
    const { code } = run(() => Promise.reject(refused))
    expect(await code).toBe(1)
    expect(lines).toEqual([`The site is not running at ${SITE}. Start it with: npm run dev`])
  })

  it.each([
    [() => new Response(null, { status: 401 }), /JOBS_SECRET/],
    [() => new Response('<html>', { status: 200 }), /another program/],
    [() => new Response(null, { status: 503 }), /503/],
  ])('says what is wrong with another answer', async (answer, words) => {
    const { code } = run(async () => answer())
    expect(await code).toBe(1)
    expect(lines.join()).toMatch(words)
    expect(lines.join()).not.toContain(SECRET)
  })
})
