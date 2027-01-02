import 'server-only'
import { z } from 'zod'
import { seal, unseal } from '@/lib/auth/seal'
import { privateCookie } from '@/lib/auth/session-cookies'
import type { Result, SignedIn } from '@/lib/auth/types'
import {
  dropSession,
  logFault,
  no,
  openSession,
  openVisit,
  orDown,
  type Provider,
  refusedBy,
  unanswered,
  type Verdict,
} from '@/lib/auth/visit'
import { serverEnv } from '@/lib/env/server'

// Signing in with Google and Microsoft (specs/006 research R9). Call it from Server Actions and route handlers.

const PROVIDER_COOKIE = 'eg-provider'
const PROVIDER_SECONDS = 15 * 60

const providerReturn = z.object({
  provider: z.enum(['google', 'azure']),
  next: z.string().nullable(),
  stay: z.boolean(),
})

/** The address to send the browser to. It comes back to /auth/callback. `next` is checked before and after. */
export function startProvider(
  provider: Provider,
  input: { next: string | null; stay: boolean },
): Promise<Result<{ url: string }, 'not_offered' | 'down'>> {
  return orDown('starting a provider', async () => {
    if (!serverEnv.AUTH_PROVIDERS.includes(provider)) return no('not_offered')
    const visit = await openVisit()
    const { data, error } = await visit.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: new URL('/auth/callback', serverEnv.NEXT_PUBLIC_SITE_URL).href,
        skipBrowserRedirect: true,
        // Microsoft gives the address only when asked.
        ...(provider === 'azure' ? { scopes: 'email' } : {}),
      },
    })
    if (error) return unanswered('starting a provider', error)
    const value: z.infer<typeof providerReturn> = {
      provider,
      next: input.next,
      stay: input.stay,
    }
    visit.set(
      PROVIDER_COOKIE,
      seal(value, { purpose: 'provider_return', ttlSeconds: PROVIDER_SECONDS }, serverEnv.AUTH_HASH_KEY),
      privateCookie(PROVIDER_SECONDS),
    )
    visit.save()
    return { ok: true, url: data.url }
  })
}

/**
 * What the provider's answer at /auth/callback brings: `code`, or `error`, `error_code` and `error_description`. Also
 * a refusal tells the page that the person wanted.
 */
export async function finishProvider(answer: {
  code?: string
  error?: string
  errorCode?: string
  errorDescription?: string
}): Promise<
  Result<{ access: SignedIn }, 'cancelled' | 'unconfirmed' | 'start_again' | 'paused' | 'down'> & {
    next: string | null
  }
> {
  let next: string | null = null
  const result = await orDown('coming back from a provider', async () => {
    const visit = await openVisit()
    const sealed = visit.cookie(PROVIDER_COOKIE)
    const started = unseal(
      sealed,
      { purpose: 'provider_return', schema: providerReturn },
      serverEnv.AUTH_HASH_KEY,
    )
    if (!started) return no('start_again')
    const { provider, stay } = started
    next = started.next

    if (answer.errorCode === 'provider_email_needs_verification') return no('unconfirmed')
    if (answer.errorDescription === NEW_ONE_REFUSED) {
      logFault('storing the identity of a provider', { code: answer.errorCode })
      return no('unconfirmed')
    }
    if (NO_PROVEN_ADDRESS.includes(answer.errorDescription ?? '')) return no('unconfirmed')
    // The service says access_denied here too, and nobody cancelled.
    if (['user_banned', 'email_exists'].includes(answer.errorCode ?? '')) return no('start_again')
    if (answer.error === 'access_denied') return no('cancelled')
    if (answer.error) return unanswered('a provider', { code: answer.errorCode })
    const { code } = answer
    if (!code) return no('start_again')

    visit.drop(PROVIDER_COOKIE)
    return openSession(
      visit,
      provider,
      {},
      stay,
      async (): Promise<Verdict<null, 'start_again' | 'paused' | 'unconfirmed'>> => {
        const { data, error } = await visit.auth.exchangeCodeForSession(code)
        if (error) return refusedBy('a provider', error, OLD_PROVIDER_CODE, 'start_again')
        const { user } = data
        if (user.email && user.email_confirmed_at && vouchesFor(provider, user.identities)) {
          return { result: 'ok', userId: user.id, value: null }
        }
        await dropSession(visit)
        // Only an account that this very answer made: an older one is somebody's.
        const isNew = Date.now() - Date.parse(user.created_at) < 10 * 60 * 1000
        if (isNew && user.identities?.every((identity) => identity.provider === provider)) {
          const { error: kept } = await visit.server.auth.admin.deleteUser(user.id)
          if (kept) logFault('deleting an unconfirmed account', kept)
        }
        return { result: 'refused', reason: 'unconfirmed' }
      },
    )
  })
  return { ...result, next }
}

/**
 * The database stores no identity with an unproven address (trigger refuse_unproven_identity), and the service passes
 * that on as a fault of its own, with nothing but its sentence to know it by. A real fault at that step reads the
 * same. The email link is then right as well, but somebody should see it: hence the log.
 */
const NEW_ONE_REFUSED = 'Error creating identity'
const NO_PROVEN_ADDRESS = [
  // The same refusal for an identity that the service knows already: the sentence of the trigger.
  'the provider did not confirm this address',
  'Error getting user email from external provider',
]
const OLD_PROVIDER_CODE = [
  'flow_state_not_found',
  'flow_state_expired',
  'bad_code_verifier',
  'pkce_code_verifier_not_found',
  'validation_failed',
]

/**
 * Microsoft lets a company write any address into its accounts. `xms_edov` says that it owns the domain; the
 * service takes an answer without it for confirmed, we do not (research R9). `provider` is only the one that it began
 * with, and somebody can go on to the other by hand: so it must be among the identities, and each of Microsoft proven.
 */
function vouchesFor(
  provider: Provider,
  identities: { provider: string; identity_data?: Record<string, unknown> }[] = [],
): boolean {
  return (
    identities.some((identity) => identity.provider === provider) &&
    identities.every((identity) => identity.provider !== 'azure' || isProven(identity.identity_data))
  )
}

function isProven(data: unknown): boolean {
  const claims = z.object({ custom_claims: z.object({ xms_edov: z.unknown() }) }).safeParse(data)
  return claims.success && [true, 'true', '1'].some((yes) => yes === claims.data.custom_claims.xms_edov)
}
