import { beforeEach, describe, expect, it, vi } from 'vitest'

// 006 T032: a browser that blocks cookies is told so, also without scripts (spec, edge cases).

vi.mock('@/lib/env/client', () => ({ clientEnv: { NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' } }))
const brought = vi.hoisted(() => ({ cookies: [] as object[] }))
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => brought.cookies }) }))
const { readAccess } = vi.hoisted(() => ({ readAccess: vi.fn() }))
vi.mock('@/lib/auth/access', () => ({ readAccess }))
const { GET } = await import('@/app/auth/cookies/route')

const leadsTo = async (query: string) => {
  const response = await GET(new Request(`http://localhost:3000/auth/cookies${query}`))
  expect(response.status).toBe(303)
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  return response.headers.get('location')
}

beforeEach(() => {
  brought.cookies = [{ name: 'sb', value: 'x' }]
  readAccess.mockResolvedValue({ access: 'customer', person: { id: '1' } })
})

describe('after the first cookies', () => {
  it.each([
    ['', '/login?cookies=blocked'],
    ['?next=%2Fcontact', '/login?next=%2Fcontact&cookies=blocked'],
    ['?step=code', '/login?cookies=blocked'],
  ])('says with "%s" that none came back', async (query, to) => {
    brought.cookies = []
    expect(await leadsTo(query)).toBe(to)
  })

  it.each([
    ['?step=code', '/login/code'],
    ['?next=%2Fcontact', '/contact'],
    ['', '/customer'],
    ['?next=https%3A%2F%2Felsewhere.invalid%2F', '/customer'],
    ['?next=%2F%2Felsewhere.invalid', '/customer'],
  ])('leads with "%s" on to %s', async (query, to) => {
    expect(await leadsTo(query)).toBe(to)
  })

  it('leaves the looking to the browser itself when Next asks', async () => {
    const headers = { accept: 'text/x-component' }
    const response = await GET(new Request('http://localhost:3000/auth/cookies?step=code', { headers }))
    expect(response.status).toBe(204)
    expect(response.headers.get('location')).toBeNull()
  })

  it('leads an admin to the next step, and nobody back to signing in', async () => {
    readAccess.mockResolvedValue({ access: 'admin_code', person: { id: '1' } })
    expect(await leadsTo('?next=%2Fadmin%2Fteam')).toBe('/login/admin?next=%2Fadmin%2Fteam')
    readAccess.mockResolvedValue({ access: 'none', person: null })
    expect(await leadsTo('?next=%2Fcontact')).toBe('/login?next=%2Fcontact')
  })
})
