import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { clientEnv } from '@/lib/env/client'
import type { Database } from '@/types/database'

/** The browser's client, acting as the signed-in visitor under RLS. */
export function createBrowserSupabase(): SupabaseClient<Database> {
  return createBrowserClient<Database>(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  )
}
