import type { BrowserContext } from '@playwright/test'
import { createServerClient } from '@supabase/ssr'
import type { Session } from '@supabase/supabase-js'
import { localStack, SITE_URL } from './stack.ts'

// Moves a session between a browser and a test, in the cookies that lib/auth/session-cookies.ts writes.

type Cookie = { name: string; value: string }

const clientOf = (getAll: () => Cookie[], setAll: (cookies: Cookie[]) => void) =>
  createServerClient(localStack().API_URL, localStack().PUBLISHABLE_KEY, { cookies: { getAll, setAll } })

/** Signs the browser in without our pages: with a session that was opened in another way. */
export async function bringSession(context: BrowserContext, session: Session): Promise<void> {
  const cookies: Cookie[] = []
  const { error } = await clientOf(
    () => [],
    (changes) => void cookies.push(...changes.filter(({ value }) => value !== '')),
  ).auth.setSession(session)
  if (error) throw error
  await context.addCookies(
    cookies.map(({ name, value }) => ({
      name,
      value,
      url: SITE_URL,
      httpOnly: true,
      sameSite: 'Lax' as const,
    })),
  )
}

/** The session this browser holds, as a thief would read it from the disk. Null when it is signed out. */
export async function sessionIn(context: BrowserContext): Promise<Session | null> {
  const cookies = await context.cookies(SITE_URL)
  const { data } = await clientOf(
    () => cookies,
    () => {},
  ).auth.getSession()
  return data.session
}

/** Forgets the session but keeps the mark of the browser, as when a session has ended. */
export const forgetSession = (context: BrowserContext) => context.clearCookies({ name: /^sb-.*-auth-token/ })
