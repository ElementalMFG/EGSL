import 'server-only'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { checkAppleToken } from '@/lib/auth/apple-token'
import { seal, unseal } from '@/lib/auth/seal'
import { privateCookie } from '@/lib/auth/session-cookies'
import { returnPath } from '@/lib/auth/sign-in-pages'
import type { Result, SignedIn } from '@/lib/auth/types'
import {
  accountOf,
  answerOf,
  dropSession,
  logFault,
  makeLink,
  no,
  openSession,
  openVisit,
  orDown,
  personOf,
  type Provider,
  refusedBy,
  unanswered,
  type Verdict,
  type Visit,
} from '@/lib/auth/visit'
import { serverEnv } from '@/lib/env/server'

// Signing in with Google, Microsoft and Apple (specs/006 research R9). Call it from Server Actions and route handlers.

const PROVIDER_COOKIE = 'eg-provider'
const PROVIDER_SECONDS = 15 * 60

const providerReturn = z.object({
  provider: z.enum(['google', 'azure']),
  next: z.string(),
  stay: z.boolean(),
})

/** The address to send the browser to. It comes back to /auth/callback. */
export function startProvider(
  provider: Provider,
  input: { next: unknown; stay: boolean },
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
      next: returnPath(input.next, serverEnv.NEXT_PUBLIC_SITE_URL),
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

/** What the provider's answer at /auth/callback brings: `code`, or `error`, `error_code` and `error_description`. */
export function finishProvider(answer: {
  code?: string
  error?: string
  errorCode?: string
  errorDescription?: string
}): Promise<
  Result<{ access: SignedIn; next: string }, 'cancelled' | 'unconfirmed' | 'start_again' | 'paused' | 'down'>
> {
  return orDown('coming back from a provider', async () => {
    const visit = await openVisit()
    const sealed = visit.cookie(PROVIDER_COOKIE)
    const started = unseal(
      sealed,
      { purpose: 'provider_return', schema: providerReturn },
      serverEnv.AUTH_HASH_KEY,
    )
    if (!started) return no('start_again')
    const { provider, next, stay } = started

    if (answer.errorCode === 'provider_email_needs_verification') return no('unconfirmed')
    if (answer.errorDescription === NEW_ONE_REFUSED) {
      logFault('storing the identity of a provider', { code: answer.errorCode })
      return no('unconfirmed')
    }
    if (NO_PROVEN_ADDRESS.includes(answer.errorDescription ?? '')) return no('unconfirmed')
    if (answer.error === 'access_denied') return no('cancelled')
    if (answer.error) return unanswered('a provider', { code: answer.errorCode })
    const { code } = answer
    if (!code) return no('start_again')

    visit.drop(PROVIDER_COOKIE)
    const result = await openSession(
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
    return result.ok ? { ...result, next } : result
  })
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
 * service takes an answer without it for confirmed, we do not (research R9).
 */
function vouchesFor(
  provider: Provider,
  identities: { provider: string; identity_data?: Record<string, unknown> }[] | undefined,
): boolean {
  if (provider !== 'azure') return true
  const data = identities?.find((identity) => identity.provider === 'azure')?.identity_data
  const claims = z.object({ custom_claims: z.object({ xms_edov: z.unknown() }) }).safeParse(data)
  return claims.success && [true, 'true', '1'].some((yes) => yes === claims.data.custom_claims.xms_edov)
}

// Apple ---------------------------------------------------------------------------------------------
//
// Not through the service, which calls every address of Apple proven. Our server checks Apple's token itself and then
// opens the session of that address with a link that it makes and uses up in the same request.

const APPLE_COOKIE = 'eg-apple'
const appleStart = z.object({ nonce: z.string(), next: z.string(), stay: z.boolean() })
const appleName = z.object({ firstName: z.string().optional(), lastName: z.string().optional() })
/** As in lib/auth/service.ts: an old link, also after a double press, or an account that is shut. */
const LINK_REFUSED = ['otp_expired', 'user_banned', 'validation_failed']

/** The value that Apple's script must send along, as it is. It counts for 15 minutes and for one answer. */
export function startApple(input: {
  next: unknown
  stay: boolean
}): Promise<Result<{ nonce: string }, 'not_offered' | 'down'>> {
  return orDown('starting Apple', async () => {
    if (!serverEnv.AUTH_PROVIDERS.includes('apple')) return no('not_offered')
    const visit = await openVisit()
    const nonce = randomBytes(32).toString('base64url')
    const value: z.infer<typeof appleStart> = {
      nonce,
      next: returnPath(input.next, serverEnv.NEXT_PUBLIC_SITE_URL),
      stay: input.stay,
    }
    visit.set(
      APPLE_COOKIE,
      seal(value, { purpose: 'apple_nonce', ttlSeconds: PROVIDER_SECONDS }, serverEnv.AUTH_HASH_KEY),
      privateCookie(PROVIDER_SECONDS),
    )
    visit.save()
    return { ok: true, nonce }
  })
}

/**
 * `token` is `authorization.id_token` of Apple's script. `name` is its `user.name`, which comes only the first time
 * and by the browser: it is taken for a new account only. The address comes from the token and from nowhere else.
 */
export function finishApple(input: {
  token: string
  name?: unknown
}): Promise<
  Result<
    { access: SignedIn; next: string },
    'not_offered' | 'unconfirmed' | 'start_again' | 'paused' | 'down'
  >
> {
  return orDown('coming back from Apple', async () => {
    const clientId = serverEnv.NEXT_PUBLIC_APPLE_CLIENT_ID
    if (!serverEnv.AUTH_PROVIDERS.includes('apple') || !clientId) return no('not_offered')
    const visit = await openVisit()
    const started = unseal(
      visit.cookie(APPLE_COOKIE),
      { purpose: 'apple_nonce', schema: appleStart },
      serverEnv.AUTH_HASH_KEY,
    )
    if (!started) return no('start_again')
    // First of all, so that it counts once, whatever comes of it.
    visit.drop(APPLE_COOKIE)
    visit.save()

    const { next, stay, nonce } = started
    const checked = await checkAppleToken(input.token, { clientId, nonce })
    if (!checked.ok) {
      // A wrong setting would refuse everybody, and nobody would notice.
      logFault("checking Apple's token", { code: checked.why })
      return no(checked.reason)
    }
    const { email, appleId } = checked

    const userId = await accountOf(visit, email)
    const result = await openSession(
      visit,
      'apple',
      { email, userId },
      stay,
      async (): Promise<Verdict<null, 'start_again' | 'paused'>> => {
        const made = await makeLink(visit.server, 'magiclink', email)
        if (!made) return unanswered('making a link for Apple')
        const { data, error } = await visit.auth.verifyOtp({
          token_hash: made.properties.hashed_token,
          type: 'email',
        })
        // Nobody guessed anything, so it never counts as a wrong try.
        if (error) {
          return { ...refusedBy('Apple', error, LINK_REFUSED, 'start_again'), result: 'refused' }
        }
        const { user, session } = data
        if (!user || !session) return unanswered('Apple')
        try {
          await asProviderSession(visit, {
            p_user: user.id,
            p_apple_id: appleId,
            p_is_new: !made.user.email_confirmed_at,
            ...(made.user.email_confirmed_at ? {} : nameOf(input.name)),
          })
        } catch (fault) {
          // By its token: after a refused renewal this browser's client has forgotten the session already.
          const { error: kept } = await visit.server.auth.admin.signOut(session.access_token, 'local')
          if (kept) logFault('ending a refused session', kept)
          throw fault
        }
        return { result: 'ok', userId: user.id, value: null }
      },
    )
    return result.ok ? { ...result, next } : result
  })
}

/**
 * To the service, the session looks like one from an emailed code. Such a one may set a password without the current
 * one, also by a direct call. The database takes that mark away, and the new token does not have it either. It also
 * notes the Apple account and has the person told. Nothing of the session may be saved before.
 */
async function asProviderSession(
  visit: Visit,
  facts: { p_user: string; p_apple_id: string; p_is_new: boolean; p_name?: string },
) {
  const person = await personOf(visit)
  if (!person) return unanswered('reading the session of Apple')
  await answerOf(
    'open_apple_session',
    visit.server.rpc('open_apple_session', { ...facts, p_session: person.sessionId }),
  )
  const { error } = await visit.auth.refreshSession()
  if (error) unanswered('renewing the session of Apple', error)
}

function nameOf(given: unknown): { p_name?: string } {
  const { firstName = '', lastName = '' } = appleName.safeParse(given).data ?? {}
  const name = `${firstName.trim()} ${lastName.trim()}`.trim().slice(0, 120).trim()
  return name ? { p_name: name } : {}
}
