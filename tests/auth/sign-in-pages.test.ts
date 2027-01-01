import { describe, expect, it } from 'vitest'
import { pageAfter } from '@/lib/auth/sign-in-pages'

const SITE = 'https://example.test'

describe('pageAfter()', () => {
  it.each([
    ['admin', undefined, '/admin'],
    ['admin', '/admin/team?reset=1', '/admin/team?reset=1'],
    // An admin can be a customer too.
    ['admin', '/customer', '/customer'],
    ['admin', '/login/admin', '/admin'],
    ['admin', 'https://elsewhere.test/admin', '/admin'],
    ['customer', undefined, '/customer'],
    ['customer', '/customer/quotes', '/customer/quotes'],
    ['customer', '//elsewhere.test', '/customer'],
    ['admin_code', undefined, '/login/admin'],
    ['admin_code', '/admin/team', '/login/admin?next=%2Fadmin%2Fteam'],
    ['admin_apps', ['/a', '/b'], '/login/admin'],
  ] as const)('leads "%s" that asked for %j to %s', (access, next, page) => {
    expect(pageAfter(access, next, SITE)).toBe(page)
  })
})
