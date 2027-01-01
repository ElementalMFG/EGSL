import 'server-only'
import type { CookieMethodsServer, CookieOptions } from '@supabase/ssr'
import { clientEnv } from '@/lib/env/client'

// How every server client keeps the session in the browser and how it meets a service that is down
// (specs/006 research R4). lib/supabase/server.ts and lib/auth/service-client.ts use the same function.

export type Cookie = { name: string; value: string }
export type CookieStore = {
  getAll(): Cookie[]
  set(name: string, value: string, options: CookieOptions): void
}

/** Says that the person chose "Stay signed in". Without it the session ends with the browser. */
export const STAY_COOKIE = 'eg-stay'

/** Set for a moment after a link signed somebody in: the next page then says whose account it is (research R14). */
export const BY_LINK_COOKIE = 'eg-by-link'
export const BY_LINK_SECONDS = 60
/** Whom an email went to (asked-address.ts). Signing out drops it: others may use the computer too. */
export const ADDRESS_COOKIE = 'eg-address'

// The database ends a session much sooner (auth.customer_idle_days); this only has to be longer.
const STAY_SECONDS = 180 * 86_400
const TIME_LIMIT_MS = 5000
const DOWN = 'service_down'

/** For every cookie of signing in. Without `maxAge` it ends with the browser. */
export const privateCookie = (maxAge?: number): CookieOptions => ({
  path: '/',
  httpOnly: true,
  sameSite: 'lax',
  secure: clientEnv.NEXT_PUBLIC_SITE_URL.trim().toLowerCase().startsWith('https:'),
  ...(maxAge === undefined ? {} : { maxAge }),
})

export const stayCookie = (): CookieOptions => privateCookie(STAY_SECONDS)

// The name supabase-js gives it. A long session is cut into `.0`, `.1` and so on.
const NAME = `sb-${new URL(clientEnv.NEXT_PUBLIC_SUPABASE_URL).hostname.split('.')[0]}-auth-token`
export const isSessionCookie = (name: string): boolean =>
  name === NAME || (name.startsWith(`${NAME}.`) && /^\d+$/.test(name.slice(NAME.length + 1)))

/** `fetch` with a time limit for the sign-in service and the database. Files have none. */
export const limitedFetch = (
  input: string | URL | Request,
  init?: RequestInit,
  milliseconds = TIME_LIMIT_MS,
): Promise<Response> => {
  const { pathname } = new URL(input instanceof Request ? input.url : input)
  if (!/^\/(auth|rest)\/v1\//.test(pathname)) return fetch(input, init)
  const limit = AbortSignal.timeout(milliseconds)
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit })
}

/** Whether an error of the service or the database means "no answer" and not "no". */
export function isDown(error: { status?: number; code?: string } | null | undefined): boolean {
  const { status, code } = error ?? {}
  return code === DOWN || status === 0 || status === 429 || (status ?? 0) >= 500
}

/** The options for createServerClient(). `renewalLimit`: how long a renewal may hold up the page. */
export function sessionInCookies(
  store: CookieStore,
  renewalLimit?: number,
): {
  cookies: CookieMethodsServer
  global: { fetch: typeof fetch }
} {
  const stays = () => store.getAll().some(({ name, value }) => name === STAY_COOKIE && value === '1')
  let unanswered = false

  return {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (changes) => {
        let renewed = false
        for (const { name, value, options } of changes) {
          const removes = options.maxAge === 0
          // The session is not over because nobody answered.
          if (removes && unanswered) continue
          store.set(name, value, removes ? privateCookie(0) : stays() ? stayCookie() : privateCookie())
          renewed ||= !removes
        }
        // The choice lasts as long as the session, not only for a time after it was made.
        if (renewed && stays()) store.set(STAY_COOKIE, '1', stayCookie())
      },
    },
    global: {
      /**
       * A renewal without an answer would be tried again for half a minute, while the page waits. So it becomes
       * a refusal at once, and `unanswered` keeps the session from being removed for it.
       */
      fetch: async (input, init) => {
        if (!String(input).includes('grant_type=refresh_token')) return limitedFetch(input, init)
        const response = await limitedFetch(input, init, renewalLimit).catch(() => null)
        unanswered = !response || isDown(response)
        return response && !unanswered ? response : Response.json({ error_code: DOWN }, { status: 424 })
      },
    },
  }
}
