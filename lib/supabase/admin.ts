import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { serverEnv } from '@/lib/env/server'
import type { Database } from '@/types/database'

/**
 * The secret-key client, which bypasses RLS. Only for the places constitution VII names, after they have
 * checked who is calling. ESLint and tests/auth/guards.test.ts hold the list.
 */
export function createAdminSupabase({
  retry = true,
  ...global
}: {
  headers?: Record<string, string>
  fetch?: typeof fetch
  /** Whether a read that got no answer is tried again, for up to seven seconds. */
  retry?: boolean
} = {}): SupabaseClient<Database> {
  return createClient<Database>(serverEnv.NEXT_PUBLIC_SUPABASE_URL, serverEnv.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global,
    db: { retry },
  })
}
