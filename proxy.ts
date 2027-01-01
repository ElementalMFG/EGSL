import { type NextRequest, NextResponse } from 'next/server'
import { isLinkPage, keepLink } from '@/lib/auth/email-link'
import {
  accessOf,
  type CookieChange,
  forgetSession,
  renewSession,
  touchAdminSession,
} from '@/lib/auth/session'
import { isSessionCookie } from '@/lib/auth/session-cookies'
import { isBelow, isSignInPage, PAGE_HEADER, signInAddress } from '@/lib/auth/sign-in-pages'

// Runs before every page (specs/006 research R4, R5): renews the session, which a page cannot do because it
// cannot write cookies, and turns away from /customer and /admin who does not belong there. It is the first
// guard only: each page, action and route asks again (lib/auth/access.ts), and so does the database.

/** Makes next.config.ts answer with the page for addresses that do not exist. */
const HIDDEN_HEADER = 'x-eg-hidden'

type Verdict = 'open' | 'hidden' | '/login' | '/login/admin'

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search, origin } = request.nextUrl
  const link = request.method === 'GET' || request.method === 'HEAD' ? keepLink(request.nextUrl) : null
  if (link) return withoutToken(request, link)

  const page = pathname + search
  const cookies = request.cookies.getAll()
  const forAdmins = isBelow(pathname, '/admin')
  const guarded = forAdmins || isBelow(pathname, '/customer')
  const session = await renewSession(request.headers, cookies, { guarded })
  let { changes } = session

  let verdict: Verdict = 'open'
  if (guarded) {
    const { token } = session
    // One call for an admin at work, who is the usual visitor there.
    const atWork = token && forAdmins ? await touchAdminSession(token) : false
    if (!token || atWork === 'down') verdict = '/login'
    else if (!atWork) {
      const access = await accessOf(token)
      if (access === 'none') changes = forgetSession([...cookies, ...changes])
      if (access === 'none' || access === 'down') verdict = '/login'
      else if (forAdmins) verdict = access === 'customer' ? 'hidden' : '/login/admin'
    }
  }

  // The action checks for itself, and its answer can take the page along; a redirect here could not.
  const isAction = request.method === 'POST' && request.headers.has('next-action')
  const response =
    verdict === 'open' || verdict === 'hidden' || isAction
      ? goOn(request, page, { changes, down: session.down, hidden: verdict === 'hidden' })
      : NextResponse.redirect(
          new URL(signInAddress(verdict, page, origin), request.url),
          // 303: a form must not be sent again to the sign-in page.
          request.method === 'GET' || request.method === 'HEAD' ? 307 : 303,
        )

  for (const { name, value, options } of changes) response.cookies.set({ ...options, name, value })
  // Not on a hidden page: it must look like any address that does not exist.
  if (changes.length > 0 || (guarded && verdict !== 'hidden') || isSignInPage(pathname)) {
    response.headers.set('Cache-Control', 'private, no-store')
  }
  if (isLinkPage(pathname)) response.headers.set('Referrer-Policy', 'no-referrer')
  return response
}

/** The link of an email: what it holds goes into a sealed cookie, and out of the address and the history. */
function withoutToken(request: NextRequest, { name, value, options }: CookieChange): NextResponse {
  const response = NextResponse.redirect(new URL(request.nextUrl.pathname, request.url), 307)
  response.cookies.set({ ...options, name, value })
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')
  return response
}

/** Lets the page answer, with the session as it is now. */
function goOn(
  request: NextRequest,
  page: string,
  { changes, down, hidden }: { changes: CookieChange[]; down: boolean; hidden: boolean },
) {
  for (const { name, value, options } of changes) {
    if (options.maxAge === 0) request.cookies.delete(name)
    else request.cookies.set(name, value)
  }
  // Or the page would wait for the service once more.
  if (down) {
    for (const { name } of request.cookies.getAll()) if (isSessionCookie(name)) request.cookies.delete(name)
  }
  const headers = new Headers(request.headers)
  headers.set(PAGE_HEADER, page)
  headers.delete(HIDDEN_HEADER)
  if (hidden) headers.set(HIDDEN_HEADER, '1')
  return NextResponse.next({ request: { headers } })
}

export const config = {
  matcher: [
    // Everything that shows a page. Programs bring no session (/api), and files need none.
    '/((?!api/|_next/|.*\\.(?:avif|css|gif|ico|jpg|jpeg|js|json|map|mp4|png|svg|txt|webm|webp|woff2|xml)$).*)',
    // Whatever the name looks like.
    '/admin/:path*',
    '/customer/:path*',
  ],
}
