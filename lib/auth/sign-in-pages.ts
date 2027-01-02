import { safeNext as pathOfThisSite } from '@/lib/auth/next'
import type { SignedIn } from '@/lib/auth/types'

// Which pages belong to signing in, and how the others lead to them.

/** The page that was asked for, with its query. proxy.ts sets it on every request, so nobody can type it. */
export const PAGE_HEADER = 'x-eg-page'

const ACCOUNT = '/customer'

const decoded = (path: string) => {
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}

/** Whether the path is this page or lies below it, however it is written. */
export const isBelow = (path: string, page: string): boolean => {
  const plain = decoded(path)
  return plain === page || plain.startsWith(`${page}/`)
}

export const isSignInPage = (path: string): boolean =>
  ['/login', '/signup', '/reset-password', '/auth'].some((page) => isBelow(path, page))

/** Where to go after signing in. Never a page of signing in, which would go in circles, nor an answer for programs. */
export function returnPath(value: unknown, siteOrigin: string): string {
  const path = pathOfThisSite(value, siteOrigin)
  const { pathname } = new URL(path, siteOrigin)
  return isSignInPage(pathname) || isBelow(pathname, '/api') ? ACCOUNT : path
}

/** The sign-in page, or another step of signing in, that leads back to `page` afterwards. */
export function signInAddress(
  step: '/login' | '/login/admin' | '/signup' | '/reset-password',
  page: string | null,
  siteOrigin: string,
): string {
  const next = page && returnPath(page, siteOrigin)
  // Without a page, or from a page of signing in, there is nothing to return to.
  if (!next || (next === ACCOUNT && page !== ACCOUNT)) return step
  return `${step}?${new URLSearchParams({ next })}`
}

/** Where a person goes on after a step of signing in: an admin to the next step, or to the page they wanted. */
export function pageAfter(access: SignedIn, next: unknown, siteOrigin: string): string {
  if (access === 'customer') return returnPath(next, siteOrigin)
  if (access !== 'admin') {
    return signInAddress('/login/admin', typeof next === 'string' ? next : null, siteOrigin)
  }
  const path = returnPath(next, siteOrigin)
  return path === ACCOUNT && next !== ACCOUNT ? '/admin' : path
}
