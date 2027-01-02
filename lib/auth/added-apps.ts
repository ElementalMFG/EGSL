import 'server-only'
import { createServerSupabase } from '@/lib/supabase/server'

/**
 * How many code apps the person has who is setting them up. Asked at the service with their own token, because
 * `admin_apps` opens only for a finished admin. An accepted set-up code has deleted all older ones. Null: no answer.
 */
export async function addedApps(): Promise<number | null> {
  const { auth } = await createServerSupabase()
  const { data, error } = await auth.mfa.listFactors()
  return error ? null : data.totp.length
}
