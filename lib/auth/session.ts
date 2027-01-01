import 'server-only'
import type { CookieOptions } from '@supabase/ssr'
import { addressOf, asPerson, authOfBrowser } from '@/lib/auth/service-client'
import { type Cookie, isDown, isSessionCookie, privateCookie } from '@/lib/auth/session-cookies'
import { type Access, accessSchema } from '@/lib/auth/types'

// For proxy.ts: renews a session, and asks the database who it belongs to.

export type CookieChange = Cookie & { options: CookieOptions }
type Renewed = {
  /** To be given to the database, which checks it. Null when nobody is signed in. */
  token: string | null
  /** For the browser. */
  changes: CookieChange[]
  /** The session is still there but cannot be used now: the page must not try again. */
  down: boolean
}

export const forgetSession = (cookies: Cookie[]): CookieChange[] =>
  cookies
    .filter(({ name }) => isSessionCookie(name))
    .map(({ name }) => ({ name, value: '', options: privateCookie(0) }))

// A page for everybody can do without the session, so it does not wait long for a service that hangs.
const PUBLIC_LIMIT_MS = 1500

/** Renews the session when it is about to run out. Calls nobody before that, or without a session. */
export async function renewSession(
  headers: Headers,
  cookies: Cookie[],
  { guarded }: { guarded: boolean },
): Promise<Renewed> {
  if (!cookies.some(({ name }) => isSessionCookie(name))) return { token: null, changes: [], down: false }

  const changes: CookieChange[] = []
  const auth = authOfBrowser(
    addressOf(headers),
    {
      getAll: () => cookies,
      set: (name, value, options) => void changes.push({ name, value, options }),
    },
    guarded ? undefined : PUBLIC_LIMIT_MS,
  )
  try {
    // eslint-disable-next-line no-restricted-properties -- only renews what is old; the database checks the token
    const { data, error } = await auth.getSession()
    return { token: data.session?.access_token ?? null, changes, down: isDown(error) }
  } catch {
    // A cookie that is no session at all.
    return { token: null, changes: forgetSession(cookies), down: false }
  }
}

/** The access of a token, `none` when the database does not accept it, or `down`. */
export async function accessOf(token: string): Promise<Access | 'down'> {
  const { data, error, status } = await asPerson(token).rpc('my_access')
  if (error) return status === 401 ? 'none' : 'down'
  return accessSchema.safeParse(data).data ?? 'down'
}

/** True for an open admin session, whose use is noted at the same time. */
export async function touchAdminSession(token: string): Promise<boolean | 'down'> {
  const { data, error, status } = await asPerson(token).rpc('touch_admin_session')
  if (error) return status === 401 ? false : 'down'
  return data === true
}
