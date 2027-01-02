import 'server-only'
import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { io } from 'next/cache'
import { cookies } from 'next/headers'
import { sessionInCookies } from '@/lib/auth/session-cookies'
import { clientEnv } from '@/lib/env/client'
import type { Database } from '@/types/database'

// The message of Next's ReadonlyRequestCookiesError, which it does not export publicly.
const READ_ONLY_COOKIES = 'Cookies can only be modified in a Server Action or Route Handler'

/** A client acting as the visitor, under RLS. Make one per request; never share it. */
export async function createServerSupabase(): Promise<SupabaseClient<Database>> {
  const cookieStore = await cookies()
  // The client looks at the clock to see whether the session is still good, which no prerender may keep.
  await io()

  return createServerClient<Database>(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    sessionInCookies({
      getAll: () => cookieStore.getAll(),
      set: (name, value, options) => {
        try {
          cookieStore.set(name, value, options)
        } catch (error) {
          // A rendering Server Component cannot write cookies; `proxy.ts` refreshes the session.
          if (!(error instanceof Error && error.message.startsWith(READ_ONLY_COOKIES))) throw error
        }
      },
    }),
  )
}
