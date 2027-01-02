import 'server-only'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { appCodeHash, seal, unseal } from '@/lib/auth/seal'
import { privateCookie, STAY_COOKIE } from '@/lib/auth/session-cookies'
import type { Result, SignedIn } from '@/lib/auth/types'
import {
  accessOf,
  answerOf,
  attempt,
  bytes,
  digits,
  dropSession,
  inSession,
  logFault,
  no,
  outOfPlace,
  type Person,
  type Refusal,
  refusedBy,
  signedInAccess,
  unanswered,
  type Verdict,
  type Visit,
} from '@/lib/auth/visit'
import { serverEnv } from '@/lib/env/server'
import { CONFIRMED_NAME } from '@/lib/settings/confirmed'

// The second step of admins and their set-up (specs/006 research R3). As in lib/auth/service.ts: call it from
// Server Actions and route handlers, and a reason comes back instead of an exception.

const APP_COOKIE = 'eg-app'
const APP_SECONDS = 15 * 60

/** Uses up a code that the service has just accepted, as the service would take the same one again. */
const useUp = async (server: Visit['server'], factorId: string, token: string): Promise<boolean> =>
  (await answerOf(
    'use_app_code',
    server.rpc('use_app_code', {
      p_factor: factorId,
      p_code_hash: bytes(appCodeHash(token, serverEnv.AUTH_HASH_KEY)),
    }),
  )) === true

/** One try with an app code, for whichever app of this admin it is from. */
export async function tryAppCode(
  visit: Visit,
  person: Person,
  code: string,
): Promise<{ ok: true; value: { factorId: string } } | Refusal<'wrong' | 'used' | 'paused' | 'down'>> {
  const token = digits(code)
  if (token.length !== 6) return no('wrong')
  const apps = await appsOf(visit, person)

  return attempt(
    visit,
    'app_code',
    { userId: person.id },
    async (): Promise<Verdict<{ factorId: string }, 'wrong' | 'used' | 'paused'>> => {
      for (const { factor_id: factorId } of apps) {
        const { error } = await visit.auth.mfa.challengeAndVerify({ factorId, code: token })
        if (!error) {
          return (await useUp(visit.server, factorId, token))
            ? { result: 'ok', userId: person.id, value: { factorId } }
            : { result: 'wrong', reason: 'used' }
        }
        const verdict = refusedBy('app_code', error, WRONG_APP_CODE, 'wrong')
        if (verdict.result !== 'wrong') return verdict
      }
      return { result: 'wrong', reason: 'wrong' }
    },
  )
}
const WRONG_APP_CODE = ['mfa_verification_failed', 'mfa_challenge_expired']

/** The apps that count. */
export const appsOf = async ({ server }: Visit, { id }: Person) =>
  (await answerOf(
    'admin_apps',
    server.from('admin_apps').select('factor_id').eq('user_id', id).order('added_at'),
  )) ?? []

/** Lets the admin in: the database checks once more that password and code belong to this session. */
const registers = async ({ server }: Visit, person: Person, factorId: string): Promise<boolean> =>
  (await answerOf(
    'register_admin_session',
    server.rpc('register_admin_session', {
      p_user: person.id,
      p_session: person.sessionId,
      p_factor: factorId,
    }),
  )) === true

/** Notes the fresh code: it allows one change, within two minutes. */
const allowsChange = async ({ server }: Visit, person: Person, factorId: string): Promise<boolean> =>
  (await answerOf(
    'record_fresh_code',
    server.rpc('record_fresh_code', { p_session: person.sessionId, p_factor: factorId }),
  )) === true

/**
 * `sign_in`: the second step after the password. `change`: a fresh code for one change to an admin, which must
 * follow within two minutes. `used`: the code was right, but it works only once.
 */
export function verifyAppCode(input: {
  code: string
  purpose: 'sign_in' | 'change'
}): Promise<
  Result<
    { access: SignedIn },
    'wrong' | 'used' | 'paused' | 'signed_out' | 'not_allowed' | 'password_first' | 'down'
  >
> {
  return inSession('checking an app code', async (visit, person) => {
    const signsIn = input.purpose === 'sign_in'
    const fault = outOfPlace(await accessOf(visit), [signsIn ? 'admin_code' : 'admin'])
    if (fault) return no(fault)

    const tried = await tryAppCode(visit, person, input.code)
    if (!tried.ok) return tried
    // Only now that the try is closed: otherwise `down` could leave an open admin session behind.
    const { factorId } = tried.value
    const done = await (signsIn ? registers : allowsChange)(visit, person, factorId)
    return done ? { ok: true, access: await signedInAccess(visit) } : no('password_first')
  })
}

// The set-up of an admin --------------------------------------------------------------------------------

/** Within its hour the code can be given again, which starts the set-up over. */
export function giveSetupCode(
  code: string,
): Promise<
  Result<
    { access: SignedIn },
    'wrong' | 'paused' | 'code_ended' | 'signed_out' | 'not_allowed' | 'password_first' | 'down'
  >
> {
  return inSession('checking a set-up code', async (visit, person) => {
    const fault = outOfPlace(await accessOf(visit), ['admin_setup_code', 'admin_apps'])
    if (fault) return no(fault)
    const tried = await attempt(visit, 'setup_code', { userId: person.id }, async () => {
      const accepted = await answerOf(
        'accept_setup_code',
        visit.server.rpc('accept_setup_code', {
          p_user: person.id,
          p_session: person.sessionId,
          p_code: code.slice(0, 100),
        }),
      )
      return accepted === true
        ? { result: 'ok', userId: person.id, value: null }
        : { result: 'wrong', reason: 'wrong' }
    })
    if (tried.ok) return { ok: true, access: await signedInAccess(visit) }
    // Waiting helps against a pause, but not when the code itself has ended.
    const { data: ended } = await visit.server.rpc('setup_code_is_dead', { p_user: person.id })
    return ended === true ? no('code_ended') : tried
  })
}

const startedApp = z.object({ factorId: z.uuid(), userId: z.uuid(), sessionId: z.uuid(), name: z.string() })

/**
 * Begins a code app. `qrCode` is the address of a picture, `secret` the key as text; both are shown this once.
 * Which app it is stays sealed in a cookie, so confirmApp() never takes one from a form.
 */
export function startApp(
  name: string,
): Promise<
  Result<{ qrCode: string; secret: string }, 'signed_out' | 'not_allowed' | 'password_first' | 'down'>
> {
  return inSession('starting a code app', async (visit, person) => {
    const fault = outOfPlace(await accessOf(visit), ['admin_apps', 'admin'])
    if (fault) return no(fault)
    const { mfa } = visit.auth

    // Those begun and never confirmed, or ten of them would stop the next.
    const { data: factors, error: unread } = await mfa.listFactors()
    if (unread) return unanswered('listing code apps', unread)
    for (const { id, status } of factors.all) {
      if (status === 'unverified') await mfa.unenroll({ factorId: id })
    }

    const { data, error } = await mfa.enroll({
      factorType: 'totp',
      issuer: CONFIRMED_NAME,
      // Ours is in admin_apps; the service only wants them to differ.
      friendlyName: randomUUID(),
    })
    if (error) return unanswered('starting a code app', error)

    const plain = Array.from(name.replace(/\p{C}/gu, '').trim()).slice(0, 40).join('').trim()
    const value: z.infer<typeof startedApp> = {
      factorId: data.id,
      userId: person.id,
      sessionId: person.sessionId,
      name: plain || 'App',
    }
    visit.set(
      APP_COOKIE,
      seal(value, { purpose: 'admin_app', ttlSeconds: APP_SECONDS }, serverEnv.AUTH_HASH_KEY),
      privateCookie(APP_SECONDS),
    )
    return { ok: true, qrCode: data.totp.qr_code, secret: data.totp.secret }
  })
}

/**
 * Adds the app that startApp() began. After the second one of a set-up the admin is in at once, or has to begin
 * again with the password when that was more than 15 minutes ago. A finished admin needs
 * verifyAppCode({ purpose: 'change' }) just before, with an app they already have.
 */
export function confirmApp(
  code: string,
): Promise<
  Result<
    { access: SignedIn },
    | 'wrong'
    | 'paused'
    | 'start_again'
    | 'fresh_code_needed'
    | 'signed_out'
    | 'not_allowed'
    | 'password_first'
    | 'down'
  >
> {
  return inSession('confirming a code app', async (visit, person) => {
    const before = await accessOf(visit)
    const fault = outOfPlace(before, ['admin_apps', 'admin'])
    if (fault) return no(fault)
    const app = unseal(
      visit.cookie(APP_COOKIE),
      { purpose: 'admin_app', schema: startedApp },
      serverEnv.AUTH_HASH_KEY,
    )
    if (!app || app.userId !== person.id || app.sessionId !== person.sessionId) return no('start_again')
    const token = digits(code)
    if (token.length !== 6) return no('wrong')
    const { server, auth } = visit

    const tried = await attempt(visit, 'app_code', { userId: person.id }, async () => {
      const { error } = await auth.mfa.challengeAndVerify({ factorId: app.factorId, code: token })
      if (error?.code === 'mfa_factor_not_found') return { result: 'refused', reason: 'start_again' }
      if (error) return refusedBy('app_code', error, WRONG_APP_CODE, 'wrong')

      const added = await server.rpc('add_admin_app', {
        p_user: person.id,
        p_session: person.sessionId,
        p_factor: app.factorId,
        p_name: app.name,
      })
      if (added.error) {
        // The service holds it as confirmed, but it never counted.
        const { error: left } = await auth.mfa.unenroll({ factorId: app.factorId })
        if (left) logFault('removing a refused code app', left)
        if (added.error.code !== '42501') return unanswered('add_admin_app', added.error)
        return { result: 'refused', reason: before === 'admin' ? 'fresh_code_needed' : 'start_again' }
      }
      if (!(await useUp(server, app.factorId, token))) return unanswered('use_app_code')
      return { result: 'ok', userId: person.id, value: null }
    })
    if (!tried.ok) return tried
    visit.drop(APP_COOKIE)

    const access = await signedInAccess(visit)
    if (access !== 'admin_code' || !(await registers(visit, person, app.factorId)))
      return { ok: true, access }
    return { ok: true, access: await signedInAccess(visit) }
  })
}

/**
 * Removes one of the person's own apps; `appCode` may be from any of them, also from this one. The database ends
 * the sessions that lean on the app. `signedOut`: this one was among them, and the browser has forgotten it.
 */
export function removeApp(input: {
  factorId: string
  appCode: string
}): Promise<
  Result<
    { signedOut: boolean },
    'wrong' | 'used' | 'paused' | 'signed_out' | 'not_allowed' | 'password_first' | 'last_app' | 'down'
  >
> {
  return inSession('removing a code app', async (visit, person) => {
    const fault = outOfPlace(await accessOf(visit), ['admin'])
    if (fault) return no(fault)
    // Before the code, which works only once. The database checks both again.
    const factorId = z.uuid().safeParse(input.factorId).data
    const apps = await appsOf(visit, person)
    if (!factorId || !apps.some(({ factor_id: own }) => own === factorId)) return no('not_allowed')
    if (apps.length < 2) return no('last_app')

    const tried = await tryAppCode(visit, person, input.appCode)
    if (!tried.ok) return tried
    if (!(await allowsChange(visit, person, tried.value.factorId))) return no('password_first')
    const { error } = await visit.server.rpc('remove_admin_app', {
      p_user: person.id,
      p_session: person.sessionId,
      p_factor: factorId,
    })
    if (error) {
      const reason = REMOVAL_REFUSED.get(error.code)
      return reason ? no(reason) : unanswered('remove_admin_app', error)
    }

    // It is removed, whatever happens now.
    const access = await accessOf(visit).catch(() => null)
    if (access !== 'none') return { ok: true, signedOut: false }
    await dropSession(visit)
    visit.forgetSession()
    visit.drop(STAY_COOKIE)
    return { ok: true, signedOut: true }
  })
}
// Another window was faster, or the session ended meanwhile.
const REMOVAL_REFUSED = new Map<string, 'not_allowed' | 'last_app' | 'password_first'>([
  ['P0002', 'not_allowed'],
  ['55000', 'last_app'],
  ['42501', 'password_first'],
])
