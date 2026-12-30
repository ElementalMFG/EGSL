import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { serverEnv } from '@/lib/env/server'
import type { Database } from '@/types/database'

/**
 * The secret-key client, which bypasses RLS. Only for the Stripe webhook and admin server actions,
 * after they have checked who is calling.
 */
export function createAdminSupabase(): SupabaseClient<Database> {
  return createClient<Database>(serverEnv.NEXT_PUBLIC_SUPABASE_URL, serverEnv.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
