import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// 006 T032: the address that somebody asked an email for travels in a sealed cookie, never in the page address.

const store = vi.hoisted(() => new Map<string, { value: string; options: Record<string, unknown> }>())
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => store.get(name),
    set: (name: string, value: string, options: Record<string, unknown>) =>
      void (options.maxAge === 0 ? store.delete(name) : store.set(name, { value, options })),
  }),
}))
vi.mock('@/lib/env/server', () => ({ serverEnv: { AUTH_HASH_KEY: 'test-key-'.repeat(5) } }))
vi.mock('@/lib/env/client', () => ({
  clientEnv: {
    NEXT_PUBLIC_SITE_URL: 'https://site.example.test',
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  },
}))

// For the one test that also types a code.
const { signInWithCode } = vi.hoisted(() => ({
  signInWithCode: vi.fn(async () => ({ ok: false, reason: 'wrong' })),
}))
vi.mock('@/lib/auth/service', () => ({ signInWithCode }))
vi.mock('@/lib/auth/admin-apps', () => ({}))
vi.mock('@/lib/auth/access', () => ({}))
vi.mock('@/lib/auth/added-apps', () => ({}))
vi.mock('@/lib/auth/robots', () => ({}))
vi.mock('@/lib/supabase/server', () => ({}))

const { askedAddress, forgetAddress, keepAddress, waitOf } = await import('@/lib/auth/asked-address')
const EMAIL = 'person@example.test'

beforeEach(() => store.clear())
afterEach(() => void vi.useRealTimers())

describe('the address between the steps', () => {
  it('comes back with the page to return to and the choice to stay signed in', async () => {
    const before = Date.now()
    await keepAddress('sign_in', { email: EMAIL, next: '/contact', stay: true })
    const asked = await askedAddress('sign_in')
    expect(asked).toMatchObject({ email: EMAIL, next: '/contact', stay: true })
    expect(asked?.at).toBeGreaterThanOrEqual(before)
  })

  it('cannot be read or changed by the browser, nor seen by its scripts', async () => {
    await keepAddress('sign_in', { email: EMAIL, next: null, stay: false })
    const [[name, kept]] = [...store] as [[string, { value: string; options: Record<string, unknown> }]]
    expect(Buffer.from(kept.value, 'base64url').toString()).not.toContain(EMAIL)
    expect(kept.options).toMatchObject({ httpOnly: true, sameSite: 'lax', secure: true, path: '/' })
    store.set(name, { ...kept, value: `${kept.value.startsWith('A') ? 'B' : 'A'}${kept.value.slice(1)}` })
    expect(await askedAddress('sign_in')).toBeNull()
  })

  it('is good for the step it was given for only', async () => {
    await keepAddress('reset', { email: EMAIL, next: null, stay: false })
    expect(await askedAddress('sign_in')).toBeNull()
    expect(await askedAddress('reset')).toMatchObject({ email: EMAIL })
  })

  it('outlives the code, so that somebody who is late hears it and still has the address', async () => {
    const { giveEmailCode } = await import('@/lib/auth/actions')
    await keepAddress('sign_in', { email: EMAIL, next: null, stay: false })
    const start = Date.now()
    vi.useFakeTimers({ toFake: ['Date'], now: start + 61 * 60_000 })
    const form = new FormData()
    form.set('code', '12345678')
    expect(await giveEmailCode({}, form)).toMatchObject({
      faults: { code: 'That code is not right or too old.' },
    })
    expect(signInWithCode).toHaveBeenCalledWith({ email: EMAIL, code: '12345678', stay: false })
    expect(await askedAddress('sign_in')).toMatchObject({ email: EMAIL })
    // But not for long: others may use the computer too.
    expect([...store.values()][0]?.options.maxAge).toBe(7200)
    vi.setSystemTime(start + 7_200_000)
    expect(await askedAddress('sign_in')).toBeNull()
  })

  it('is gone when it was used, and nobody has one who never asked', async () => {
    expect(await askedAddress('sign_in')).toBeNull()
    await keepAddress('sign_in', { email: EMAIL, next: null, stay: false })
    await forgetAddress()
    expect(await askedAddress('sign_in')).toBeNull()
  })
})

describe('the wait before "Send again"', () => {
  it.each([
    [0, 60],
    [10_400, 50],
    [59_999, 1],
    [60_000, 0],
    [3_600_000, 0],
    // The clock of the server was put back.
    [-5_000_000, 60],
  ])('%i ms after asking is %i seconds', (passed, wait) => {
    expect(waitOf({ at: 1_000_000_000 }, 1_000_000_000 + passed)).toBe(wait)
  })
})
