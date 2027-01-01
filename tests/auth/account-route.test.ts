import { expect, it, vi } from 'vitest'

// 006 T033: the page for addresses that do not exist is the same for everybody (R5), and asks here whose header it has.

const brought = vi.hoisted(() => ({ byLink: false }))
vi.mock('@/lib/env/client', () => ({
  clientEnv: {
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  },
}))
vi.mock('next/headers', () => ({ cookies: async () => ({ has: () => brought.byLink }) }))
const { readAccess } = vi.hoisted(() => ({ readAccess: vi.fn() }))
vi.mock('@/lib/auth/access', () => ({ readAccess }))
const { GET } = await import('@/app/auth/account/route')

const person = { id: '1', sessionId: '2', email: 'person@example.test' }

it.each([
  ['nobody', { access: 'none', person: null }, false, null],
  ['nobody, when the service is down', { access: 'down', person: null }, false, null],
  ['a customer', { access: 'customer', person }, false, { isAdmin: false, byLink: false }],
  ['a customer who came by a link', { access: 'customer', person }, true, { isAdmin: false, byLink: true }],
  ['an admin before the app code', { access: 'admin_code', person }, false, { isAdmin: true, byLink: false }],
])('tells %s only the own address, and keeps it nowhere', async (_, access, byLink, told) => {
  readAccess.mockResolvedValue(access)
  brought.byLink = byLink
  const response = await GET()
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  expect(await response.json()).toEqual(told && { email: person.email, ...told })
})
