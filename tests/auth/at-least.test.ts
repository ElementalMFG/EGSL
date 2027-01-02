import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cookieStore, EMAIL, fakeService, stubEnvironment, VISITOR } from './fake-service'

// SC-003: the time of an answer tells nothing, also when a timer fires early. By themselves, as the other tests of
// lib/auth/service.ts replace the timers.

vi.mock('next/headers', () => ({
  cookies: async () => cookieStore(),
  headers: async () => new Headers({ 'x-forwarded-for': VISITOR }),
}))
vi.mock('next/server', () => ({ after: vi.fn() }))
vi.mock('@/lib/email/send', () => ({ sendEmail: vi.fn() }))

beforeEach(() => {
  vi.resetModules()
  stubEnvironment()
  vi.stubGlobal('fetch', fakeService().fetch)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const real = setTimeout
  vi.stubGlobal('setTimeout', (work: () => void, ms = 0) => real(work, ms / 2))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('answers a password after 600 ms, however early the timer fires', async () => {
  const { signInWithPassword } = await import('@/lib/auth/service')
  const start = performance.now()
  await signInWithPassword({
    email: EMAIL,
    password: 'violet kettle drifting north',
    stay: false,
    checkedForRobots: true,
  })
  expect(performance.now() - start).toBeGreaterThanOrEqual(600)
})
