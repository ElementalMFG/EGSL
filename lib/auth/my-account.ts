import 'server-only'
import { PROVIDER_NAMES } from '@/lib/auth/form-state'
import { inWords } from '@/lib/settings/moment'
import { createServerSupabase } from '@/lib/supabase/server'

// What the account page shows (FR-015), read with the token of the person.

const PROVIDERS: Record<string, string> = PROVIDER_NAMES
const HOW: Record<string, string> = {
  password: 'Password',
  code: 'Code from an email',
  link: 'Link from an email',
  ...PROVIDERS,
}
const RESULT: Record<string, string> = { ok: 'Signed in', wrong: 'Wrong', paused: 'Paused' }
const NEWEST = 20

export type MyAccount = {
  name: string | null
  hasPassword: boolean
  /** An admin with code apps: a new password also needs a code. */
  needsAppCode: boolean
  /** In words. */
  ways: string[]
  /** All in words, the newest first. */
  signIns: { id: number; when: string; how: string; device: string; result: string }[]
}

/** `me` comes from requireUser(). Null when something does not answer. */
export async function readMyAccount(me: string): Promise<MyAccount | null> {
  const supabase = await createServerSupabase()
  const [customer, events, zone, service] = await Promise.all([
    supabase.from('customers').select('name, password_set_at').eq('id', me).maybeSingle(),
    supabase
      .from('sign_in_events')
      .select('id, at, kind, result, device')
      // An admin may read those of everybody.
      .eq('user_id', me)
      .in('kind', Object.keys(HOW))
      .in('result', Object.keys(RESULT))
      .order('at', { ascending: false })
      .limit(NEWEST),
    // The table of the settings is for admins only.
    supabase.rpc('public_settings').eq('key', 'business.timezone').maybeSingle(),
    // Only the service knows the providers. Who is asking is settled already.
    supabase.auth.getUser(),
  ])
  const { user } = service.data
  if (!customer.data || !events.data || !user) return null
  const hasPassword = customer.data.password_set_at !== null
  return {
    name: customer.data.name,
    hasPassword,
    needsAppCode: user.factors?.some(({ status }) => status === 'verified') ?? false,
    ways: [
      'Code or link by email',
      ...(hasPassword ? ['Password'] : []),
      ...(user.identities ?? []).flatMap(({ provider }) => PROVIDERS[provider] ?? []),
    ],
    signIns: events.data.map(({ id, at, kind, result, device }) => ({
      id,
      when: inWords(at, zone.data?.value, 'short'),
      how: HOW[kind] ?? kind,
      device: device ?? 'Unknown',
      result: RESULT[result] ?? result,
    })),
  }
}
