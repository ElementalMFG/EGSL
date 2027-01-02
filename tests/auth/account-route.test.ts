import { expect, it, vi } from 'vitest'

// 006 T033: the page for addresses that do not exist is the same for everybody (R5), and asks here whose header it has.

const brought = vi.hoisted(() => ({ note: undefined as string | undefined }))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (brought.note === undefined ? undefined : { value: brought.note }) }),
}))
const { readAccess } = vi.hoisted(() => ({ readAccess: vi.fn() }))
vi.mock('@/lib/auth/access', () => ({ readAccess }))
const { GET } = await import('@/app/auth/account/route')

const person = { id: '1', sessionId: '2', email: 'person@example.test' }

// What everybody knows who is signed in. `byLink` goes as soon as the header reads `note`.
const plain = { isAdmin: false, note: null, byLink: false }

it.each([
  ['nobody', { access: 'none', person: null }, undefined, null],
  ['nobody, whatever just happened', { access: 'none', person: null }, 'registered', null],
  ['nobody, when the service is down', { access: 'down', person: null }, undefined, null],
  ['a customer', { access: 'customer', person }, undefined, plain],
  ['who came by a link', { access: 'customer', person }, 'link', { ...plain, note: 'link', byLink: true }],
  [
    'who registered',
    { access: 'customer', person },
    'registered',
    { ...plain, note: 'registered', byLink: true },
  ],
  [
    'who has a new password',
    { access: 'customer', person },
    'password',
    { ...plain, note: 'password', byLink: true },
  ],
  ['who wrote the cookie by hand', { access: 'customer', person }, 'toString', plain],
  ['an admin before the app code', { access: 'admin_code', person }, undefined, { ...plain, isAdmin: true }],
])('tells %s only the own address, and keeps it nowhere', async (_, access, note, told) => {
  readAccess.mockResolvedValue(access)
  brought.note = note
  const response = await GET()
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  expect(await response.json()).toEqual(told && { email: person.email, ...told })
})
