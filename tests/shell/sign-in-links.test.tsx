// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { SignInLinks } from '@/components/auth/sign-in-links'

// 006 T033: signing in from any page leads back to it (FR-004, US2 scenario 5).

const place = vi.hoisted(() => ({ pathname: '/', search: '' }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => place.pathname,
  useSearchParams: () => new URLSearchParams(place.search),
}))

it.each([
  ['/', '', '?next=%2F'],
  ['/contact', '', '?next=%2Fcontact'],
  ['/rentals', 'type=audio&page=2', '?next=%2Frentals%3Ftype%3Daudio%26page%3D2'],
  // On the pages of signing in the way back stays what it was, and is never one of them.
  ['/login', 'next=%2Fcontact', '?next=%2Fcontact'],
  ['/login/code', '', ''],
  ['/signup', 'other=1', ''],
])('on %s with "%s" the links carry "%s"', (pathname, search, query) => {
  Object.assign(place, { pathname, search })
  const { unmount } = render(<SignInLinks />)
  expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute('href', `/login${query}`)
  expect(screen.getByRole('link', { name: 'Get Started' })).toHaveAttribute('href', `/signup${query}`)
  unmount()
})
