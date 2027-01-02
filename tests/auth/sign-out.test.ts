import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/auth/sign-out/route'
import { signOut } from '@/lib/auth/service'

// 006 research R14: a plain form post and then a whole new page, so nothing of the last ones stays in the browser.

vi.mock('@/lib/auth/service', () => ({ signOut: vi.fn() }))
vi.mock('@/lib/env/client', () => ({ clientEnv: { NEXT_PUBLIC_SITE_URL: 'https://example.test' } }))

const press = (fields: Record<string, string> = {}, headers: Record<string, string> = {}) =>
  POST(
    new Request('https://example.test/auth/sign-out', {
      method: 'POST',
      body: new URLSearchParams(fields),
      headers,
    }),
  )

beforeEach(() => {
  vi.mocked(signOut).mockReset().mockResolvedValue({ ok: true })
})

describe('POST /auth/sign-out', () => {
  it('signs out on this device only, and leads to the sign-in page', async () => {
    const answer = await press({}, { 'sec-fetch-site': 'same-origin' })
    expect(vi.mocked(signOut).mock.calls).toEqual([['this']])
    expect(answer.status).toBe(303)
    expect(answer.headers.get('location')).toBe('/login')
    expect(answer.headers.get('cache-control')).toBe('private, no-store')
  })

  it.each([
    ['/admin/team', '/login?next=%2Fadmin%2Fteam'],
    ['https://elsewhere.test/', '/login'],
    ['//elsewhere.test', '/login'],
  ])('remembers the page to return to: %s', async (next, leadsTo) => {
    expect((await press({ next })).headers.get('location')).toBe(leadsTo)
  })

  it('leads on when the service is down too: the browser has forgotten the session', async () => {
    vi.mocked(signOut).mockResolvedValue({ ok: false, reason: 'down' })
    expect((await press()).headers.get('location')).toBe('/login')
  })

  it.each<Record<string, string>>([
    { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'same-site' },
    { origin: 'https://elsewhere.test' },
  ])('signs nobody out for another website: %j', async (headers) => {
    expect((await press({}, headers)).status).toBe(403)
    expect(signOut).not.toHaveBeenCalled()
  })
})
