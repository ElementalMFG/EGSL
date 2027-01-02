import { beforeEach, describe, expect, it, vi } from 'vitest'
import { providerSaid } from '@/lib/auth/form-state'

// 006 T043: the way back from Google and Microsoft (User Story 4). finishProvider() has its tests in service.test.ts.

vi.mock('@/lib/env/client', () => ({ clientEnv: { NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' } }))
const { finishProvider } = vi.hoisted(() => ({ finishProvider: vi.fn() }))
vi.mock('@/lib/auth/providers', () => ({ finishProvider }))
const { GET } = await import('@/app/auth/callback/route')

const leadsTo = async (query = '?code=abc') => {
  const response = await GET(new Request(`http://localhost:3000/auth/callback${query}`))
  expect(response.status).toBe(303)
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  // The address holds the code.
  expect(response.headers.get('referrer-policy')).toBe('no-referrer')
  return response.headers.get('location')
}

beforeEach(() => vi.clearAllMocks())

describe('coming back from a provider', () => {
  it.each([
    ['customer', '/contact', '/contact'],
    ['customer', null, '/customer'],
    ['customer', 'https://elsewhere.invalid/', '/customer'],
    ['admin_code', '/admin/team', '/login/admin?next=%2Fadmin%2Fteam'],
    ['admin_code', null, '/login/admin'],
  ])('leads as %s with %s on to %s', async (access, next, to) => {
    finishProvider.mockResolvedValue({ ok: true, access, next })
    expect(await leadsTo()).toBe(to)
    expect(finishProvider).toHaveBeenCalledWith({ code: 'abc' })
  })

  it.each([
    ['cancelled', 'Signing in was cancelled.'],
    ['unconfirmed', 'This account has no confirmed email address. Sign in with a link by email instead.'],
    ['start_again', 'That took too long. Please try again.'],
    ['paused', 'Too many tries. Wait 15 minutes, or sign in with an email.'],
    ['down', 'Signing in does not work just now. Please try again in a few minutes.'],
  ])('leads back with the reason %s, which the sign-in page can say', async (reason, sentence) => {
    finishProvider.mockResolvedValue({ ok: false, reason, next: '/contact' })
    expect(await leadsTo()).toBe(`/login?next=%2Fcontact&reason=${reason}`)
    finishProvider.mockResolvedValue({ ok: false, reason, next: null })
    expect(await leadsTo()).toBe(`/login?reason=${reason}`)
    expect(providerSaid(reason)).toBe(sentence)
  })

  it('hands on what the provider says, and puts none of it into the address', async () => {
    finishProvider.mockResolvedValue({ ok: false, reason: 'cancelled', next: null })
    const query = '?error=access_denied&error_code=some_code&error_description=Call+this+number'
    expect(await leadsTo(query)).toBe('/login?reason=cancelled')
    expect(finishProvider).toHaveBeenCalledWith({
      error: 'access_denied',
      errorCode: 'some_code',
      errorDescription: 'Call this number',
    })
  })

  it.each([[undefined], ['something else'], ['toString'], [['cancelled']]])(
    'has no sentence for %j in the address of the sign-in page',
    (reason) => {
      expect(providerSaid(reason)).toBeUndefined()
    },
  )
})
