import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { type CookieStore, limitedFetch, sessionInCookies } from '@/lib/auth/session-cookies'
import { visitorOf } from '@/lib/auth/visitor'
import { clientEnv } from '@/lib/env/client'
import { serverEnv } from '@/lib/env/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import type { Database } from '@/types/database'

// The three ways in which lib/auth/service.ts and lib/auth/session.ts speak to the sign-in service and the
// database. ESLint and tests/auth/guards.test.ts keep everybody else away: two of them have the secret key.

/** Who is asking, for our limits and for those of the service. */
export const addressOf = (headers: Headers): string =>
  visitorOf(headers, {
    onVercel: serverEnv.VERCEL === '1',
    trustProxyHeader: serverEnv.TRUST_PROXY_HEADER === '1',
  }).ip

// The service believes it only together with the secret key, and then counts for this visitor (research R1).
const forwarded = (ip: string) => ({ 'sb-forwarded-for': ip })

/** Our server: passes the robot check and the access rules. Holds no session of the browser. */
export const asServer = (ip: string): SupabaseClient<Database> =>
  // A person waits for the answer: better none than one after many seconds.
  createAdminSupabase({ headers: forwarded(ip), fetch: limitedFetch, retry: false })

/**
 * The sign-in service with the session of this browser. Only `.auth` is handed out: the rest would act with the
 * secret key whenever nobody is signed in.
 */
export function authOfBrowser(
  ip: string,
  store: CookieStore,
  renewalLimit?: number,
): SupabaseClient<Database>['auth'] {
  const { cookies, global } = sessionInCookies(store, renewalLimit)
  return createServerClient<Database>(serverEnv.NEXT_PUBLIC_SUPABASE_URL, serverEnv.SUPABASE_SECRET_KEY, {
    cookies,
    global: { ...global, headers: forwarded(ip) },
  }).auth
}

/** Whether the sign-in service is there. Asked before anything depends on an address. */
export async function serviceAnswers(ip: string): Promise<boolean> {
  const response = await limitedFetch(new URL('/auth/v1/health', serverEnv.NEXT_PUBLIC_SUPABASE_URL), {
    headers: { ...forwarded(ip), apikey: serverEnv.SUPABASE_SECRET_KEY },
    cache: 'no-store',
  }).catch(() => null)
  return response?.ok ?? false
}

/** The database as this person sees it: the public key and their own token. */
export const asPerson = (accessToken: string): SupabaseClient<Database> =>
  createClient<Database>(clientEnv.NEXT_PUBLIC_SUPABASE_URL, clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    accessToken: async () => accessToken,
    global: { fetch: limitedFetch },
  })
