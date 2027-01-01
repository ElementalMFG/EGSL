import 'server-only'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { after } from 'next/server'
import { z } from 'zod'
import { checkPassword } from '@/lib/auth/common-passwords'
import { describeDevice } from '@/lib/auth/device'
import { normalEmail } from '@/lib/auth/normal-email'
import type { PasswordFault } from '@/lib/auth/password'
import { addressHash, seal, unseal } from '@/lib/auth/seal'
import { addressOf, asPerson, asServer, authOfBrowser, serviceAnswers } from '@/lib/auth/service-client'
import { type CookieChange, forgetSession } from '@/lib/auth/session'
import {
  type Cookie,
  isDown,
  isSessionCookie,
  privateCookie,
  STAY_COOKIE,
  stayCookie,
} from '@/lib/auth/session-cookies'
import { returnPath } from '@/lib/auth/sign-in-pages'
import { type Access, accessSchema, type Reason, type Result, type SignedIn } from '@/lib/auth/types'
import { serverEnv } from '@/lib/env/server'
import { CONFIRMED_NAME } from '@/lib/settings/confirmed'
import { sendEmail } from '@/lib/email/send'

// The only module that signs people in and out (specs/006 research R2 to R7). Call it from Server Actions and
// route handlers, which can write cookies. Nothing here throws for a wrong password, a limit or a service that
// is down: each function returns a reason. The pages turn reasons into sentences.

export type Provider = 'google' | 'azure'
type TryKind =
  'password' | 'code' | 'link' | Provider | 'app_code' | 'setup_code' | 'password_set' | 'sign_out_everywhere'

const MARK_COOKIE = 'eg-browser'
const APP_COOKIE = 'eg-app'
const PROVIDER_COOKIE = 'eg-provider'

const MARK_SECONDS = 400 * 86_400
const APP_SECONDS = 15 * 60
const PROVIDER_SECONDS = 15 * 60
/** For how long a code from an email lets its person set a password without the current one. */
const CODE_IS_FRESH_SECONDS = 15 * 60
/** Every answer to a password takes at least this long, so that its time tells nothing (SC-003). */
const PASSWORD_ANSWER_MS = 600

// Faults --------------------------------------------------------------------------------------------

type Fault = { status?: number; code?: string } | null | undefined

/** The service or the database could not do its part. */
class Unanswered extends Error {}

/** Names the step and the kind of fault. A message could hold an address, so it never gets here (FR-025). */
function logFault(step: string, fault?: unknown) {
  const { code, status, name } = (fault ?? {}) as { code?: unknown; status?: unknown; name?: unknown }
  const kind = [code, name].find((word) => typeof word === 'string' && /^\w{1,60}$/.test(word))
  const number = typeof status === 'number' ? String(status) : ''
  console.error(`Sign-in: ${step} failed (${[number, kind].filter(Boolean).join(' ') || 'no answer'})`)
}

function unanswered(step: string, fault?: unknown): never {
  logFault(step, fault)
  throw new Unanswered(step)
}

/** What a database function returned. */
async function answerOf<Data>(step: string, call: PromiseLike<{ data: Data; error: Fault; status: number }>) {
  const { data, error, status } = await call
  return error ? unanswered(step, { ...error, status }) : data
}

/** Everything that is not foreseen becomes `down`. */
async function orDown<Answer extends Result>(
  step: string,
  work: () => Promise<Answer>,
): Promise<Answer | Refusal<'down'>> {
  try {
    return await work()
  } catch (error) {
    if (!(error instanceof Unanswered)) logFault(step, error)
    return { ok: false, reason: 'down' }
  }
}

type Refusal<Why extends Reason> = { ok: false; reason: Why }
const no = <Why extends Reason>(reason: Why): Refusal<Why> => ({ ok: false, reason })

// The visit -----------------------------------------------------------------------------------------

type Person = { id: string; email: string; sessionId: string; codeAt: number }

const claimsSchema = z.object({
  sub: z.uuid(),
  session_id: z.uuid(),
  email: z.string().default(''),
  amr: z.array(z.object({ method: z.string(), timestamp: z.number() })).default([]),
})

// The generated types do not know that these arguments may be null.
const orNull = (value: string | null) => value as string
/** PostgREST takes bytes as this text. */
const bytes = (value: Buffer) => `\\x${value.toString('hex')}`

/**
 * One request of one browser. What the service says about the session is held back until save(): a session that
 * we refuse in the end never reaches the browser.
 */
async function openVisit() {
  const [store, requestHeaders] = await Promise.all([cookies(), headers()])
  const ip = addressOf(requestHeaders)
  const held = new Map<string, CookieChange>()
  const now = new Map(store.getAll().map(({ name, value }) => [name, value]))

  const set = (name: string, value: string, options: CookieChange['options']) => {
    held.set(name, { name, value, options })
    if (options.maxAge === 0) now.delete(name)
    else now.set(name, value)
  }
  const all = (): Cookie[] => Array.from(now, ([name, value]) => ({ name, value }))

  const brought = now.get(MARK_COOKIE)
  const mark = brought && /^[\w-]{43}$/.test(brought) ? brought : randomBytes(32).toString('base64url')

  return {
    ip,
    auth: authOfBrowser(ip, { getAll: all, set }),
    server: asServer(ip),
    device: describeDevice(requestHeaders.get('user-agent')),
    markHash: bytes(createHash('sha256').update(mark).digest()),
    cookie: (name: string) => now.get(name) ?? '',
    set,
    drop: (name: string) => set(name, '', privateCookie(0)),
    /** Keeps the mark in this browser for another 400 days. */
    keepMark: () => set(MARK_COOKIE, mark, privateCookie(MARK_SECONDS)),
    forgetSession: () => {
      for (const { name, value, options } of forgetSession(all())) set(name, value, options)
    },
    /** `stay`: the choice made in this request. Without it the earlier one counts. */
    save: (stay?: boolean) => {
      for (const { name, value, options } of held.values()) {
        const chosen = stay !== undefined && isSessionCookie(name) && options.maxAge !== 0
        store.set(name, value, chosen ? (stay ? stayCookie() : privateCookie()) : options)
      }
      held.clear()
    },
  }
}
type Visit = Awaited<ReturnType<typeof openVisit>>

/** Who is signed in in this browser, checked by the signature of the token. */
async function personOf({ auth }: Visit): Promise<Person | null> {
  const { data, error } = await auth.getClaims()
  if (isDown(error)) unanswered('reading the session', error)
  const claims = claimsSchema.safeParse(data?.claims)
  if (!claims.success) return null
  const { sub: id, email, session_id: sessionId, amr } = claims.data
  const codes = amr.filter(({ method }) => method === 'otp').map(({ timestamp }) => timestamp)
  return { id, email, sessionId, codeAt: Math.max(0, ...codes) }
}

/** The next step of the person who is signed in, asked with their own token. */
async function accessOf({ auth }: Visit): Promise<Access> {
  const { data } = await auth.getSession()
  if (!data.session) return 'none'
  const access = await answerOf('my_access', asPerson(data.session.access_token).rpc('my_access'))
  return accessSchema.safeParse(access).data ?? unanswered('my_access')
}

async function signedInAccess(visit: Visit): Promise<SignedIn> {
  const access = await accessOf(visit)
  return access === 'none' ? unanswered('opening the session') : access
}

/** Ends a session that we refuse, also at the service. */
async function dropSession({ auth }: Visit) {
  await auth.signOut({ scope: 'local' }).catch(() => logFault('ending a refused session'))
}

// Tries ---------------------------------------------------------------------------------------------

type Verdict<Value = unknown, Why extends Reason = Reason> =
  | { result: 'ok'; userId: string; value: Value }
  /** Right, but no sign-in: closed as `refused`, so that the history and the emails do not call it one. */
  | { result: 'right'; value: Value }
  /** `refused`: neither right nor wrong. Only `wrong` counts for a pause. */
  | { result: 'wrong' | 'refused'; reason: Why }
type ValueOf<Given extends Verdict> = Extract<Given, { value: unknown }>['value']
type ReasonOf<Given extends Verdict> = Extract<Given, { reason: Reason }>['reason']

/**
 * Asks the limits, lets `judge` decide, and closes the try, also after a fault: an open one counts as wrong.
 * A success that cannot be written down is none.
 */
async function attempt<Given extends Verdict>(
  visit: Visit,
  kind: TryKind,
  who: { email?: string; userId?: string | null },
  judge: (eventId: number) => Promise<Given>,
  { dropMark = false } = {},
): Promise<{ ok: true; value: ValueOf<Given> } | Refusal<ReasonOf<Given> | 'paused' | 'down'>> {
  const { server } = visit
  const rows = await answerOf(
    'sign_in_gate',
    server.rpc('sign_in_gate', {
      p_kind: kind,
      p_address_hash: orNull(who.email ? bytes(addressHash(who.email, serverEnv.AUTH_HASH_KEY)) : null),
      p_user_id: orNull(who.userId ?? null),
      p_ip: visit.ip,
      p_mark_hash: visit.markHash,
    }),
  )
  const gate = z
    .tuple([z.object({ decision: z.enum(['ok', 'paused']), event_id: z.number() })])
    .safeParse(rows)
  if (!gate.success) return unanswered('sign_in_gate')
  const [{ decision, event_id: eventId }] = gate.data
  if (decision === 'paused') return no('paused')

  let verdict: Verdict<ValueOf<Given>, ReasonOf<Given> | 'down'>
  try {
    verdict = (await judge(eventId)) as Verdict<ValueOf<Given>, ReasonOf<Given>>
  } catch (error) {
    if (!(error instanceof Unanswered)) logFault(kind, error)
    verdict = { result: 'refused', reason: 'down' }
  }

  const closed = await server.rpc('sign_in_result', {
    p_event_id: eventId,
    p_result: verdict.result === 'right' ? 'refused' : verdict.result,
    p_user_id: orNull(verdict.result === 'ok' ? verdict.userId : null),
    p_device: visit.device,
    p_mark_hash: orNull(dropMark ? null : visit.markHash),
  })
  if (closed.error) logFault('sign_in_result', { ...closed.error, status: closed.status })

  if ('reason' in verdict) return no(verdict.reason)
  if (closed.error) return no('down')
  if (verdict.result === 'ok' && !dropMark) visit.keepMark()
  return { ok: true, value: verdict.value }
}

/** What a refusal of the service means for the try. Anything but `wrong` is a fault and counts for nothing. */
function refusedBy<Why extends Reason>(
  step: string,
  error: Fault,
  wrong: string[],
  reason: Why,
): { result: 'wrong' | 'refused'; reason: Why | 'paused' } {
  // Too many tries at the service itself: nobody looked at this one.
  if (error?.status === 429) return { result: 'refused', reason: 'paused' }
  if (!error?.code || !wrong.includes(error.code)) return unanswered(step, error)
  return { result: 'wrong', reason }
}

/** One way of signing in: the try, then the session, with the mark and "Stay signed in". */
async function openSession<Why extends Reason>(
  visit: Visit,
  kind: TryKind,
  who: { email?: string; userId?: string | null },
  stay: boolean,
  judge: () => Promise<Verdict<null, Why>>,
): Promise<Result<{ access: SignedIn }, Why | 'paused' | 'down'>> {
  // Not before there is a new session: the browser may still hold an older one, which stays.
  let opened = false
  const tried = await attempt(visit, kind, who, async () => {
    const verdict = await judge()
    if ('reason' in verdict) return verdict
    opened = true
    return { ...verdict, value: await signedInAccess(visit) }
  })
  if (!tried.ok) {
    if (opened) await dropSession(visit)
    return tried
  }
  // An admin's session ends by the clock, so it is never kept beyond the browser.
  const keep = stay && !tried.value.startsWith('admin')
  if (keep) visit.set(STAY_COOKIE, '1', stayCookie())
  else visit.drop(STAY_COOKIE)
  visit.save(keep)
  return { ok: true, access: tried.value }
}

/** For everything a person does in their session. A renewed session is saved whatever comes of it. */
function inSession<Answer extends Result>(
  step: string,
  work: (visit: Visit, person: Person) => Promise<Answer>,
): Promise<Answer | Refusal<'signed_out' | 'down'>> {
  return orDown(step, async () => {
    const visit = await openVisit()
    try {
      const person = await personOf(visit)
      return person ? await work(visit, person) : no('signed_out')
    } finally {
      visit.save()
    }
  })
}

/** Why somebody who stands at `access` cannot do what only those at `wanted` can. Null when they can. */
function outOfPlace(access: Access, wanted: Access[]) {
  if (wanted.includes(access)) return null
  return access === 'none' ? 'signed_out' : access === 'customer' ? 'not_allowed' : 'password_first'
}

// Ways in -------------------------------------------------------------------------------------------

/** The account of a confirmed address. An address without one goes the same way through the limits. */
async function accountOf({ server }: Visit, email: string): Promise<string | null> {
  const rows = await answerOf('customers', server.from('customers').select('id').eq('email', email).limit(1))
  return rows?.[0]?.id ?? null
}

/** `access` is the next step: an admin is not in before verifyAppCode(). */
export async function signInWithPassword(input: {
  email: string
  password: string
  stay: boolean
}): Promise<Result<{ access: SignedIn }, 'wrong' | 'paused' | 'down'>> {
  const earliest = new Promise((resolve) => setTimeout(resolve, PASSWORD_ANSWER_MS))
  const result = await orDown('signing in with a password', async () => {
    const visit = await openVisit()
    const email = normalEmail(input.email)
    const userId = await accountOf(visit, email)
    return openSession(visit, 'password', { email, userId }, input.stay, async () => {
      const { data, error } = await visit.auth.signInWithPassword({ email, password: input.password })
      return error
        ? refusedBy('password', error, WRONG_PASSWORD, 'wrong')
        : { result: 'ok', userId: data.user.id, value: null }
    })
  })
  await earliest
  return result
}
// The page must not say that an address waits for its confirmation: that would tell that somebody asked.
const WRONG_PASSWORD = ['invalid_credentials', 'email_not_confirmed', 'validation_failed']
const OLD_CODE = ['otp_expired', 'user_banned', 'validation_failed']

/** `hadAccount` is for the line "You already had an account" after a registration. */
export function signInWithCode(input: {
  email: string
  code: string
  stay: boolean
}): Promise<Result<{ access: SignedIn; hadAccount: boolean }, 'wrong' | 'paused' | 'down'>> {
  return orDown('signing in with a code', async () => {
    const token = digits(input.code)
    if (token.length !== 8) return no('wrong')
    const visit = await openVisit()
    const email = normalEmail(input.email)
    const userId = await accountOf(visit, email)
    const result = await openSession(visit, 'code', { email, userId }, input.stay, async () => {
      const { data, error } = await visit.auth.verifyOtp({ email, token, type: 'email' })
      if (error) return refusedBy('code', error, OLD_CODE, 'wrong')
      return data.user ? { result: 'ok', userId: data.user.id, value: null } : unanswered('code')
    })
    return result.ok ? { ...result, hadAccount: userId !== null } : result
  })
}

/** Uses the link up, so only after a press on our page. `token` is the one requestCode() put into the link. */
export function signInWithLink(input: {
  token: string
  stay: boolean
}): Promise<Result<{ access: SignedIn }, 'old_link' | 'paused' | 'down'>> {
  return orDown('signing in with a link', async () => {
    const visit = await openVisit()
    return openSession(visit, 'link', {}, input.stay, async () => {
      const { data, error } = await visit.auth.verifyOtp({ token_hash: input.token, type: 'email' })
      if (error) return refusedBy('link', error, OLD_CODE, 'old_link')
      return data.user ? { result: 'ok', userId: data.user.id, value: null } : unanswered('link')
    })
  })
}

const digits = (code: string) => code.replace(/\D/g, '')

// Codes by email --------------------------------------------------------------------------------------

/**
 * Sends a code and a link, and answers before it knows anything about the address: `ok` is the same for a known
 * address, an unknown one, and one whose limit is reached. Without a passed check against robots
 * (`checkedForRobots`) half of the limits count.
 */
export function requestCode(
  kind: 'sign_in' | 'sign_up' | 'reset',
  input: { email: string; next: unknown; checkedForRobots: boolean },
): Promise<Result<object, 'used_up' | 'down'>> {
  return orDown('asking for a code', async () => {
    const { ip, server } = await openVisit()
    const email = normalEmail(input.email)
    // First, because a request counts also when no email can follow.
    if (!(await serviceAnswers(ip))) return no('down')
    const gate = await answerOf(
      'email_gate',
      server.rpc('email_gate', {
        p_kind: kind,
        p_address_hash: bytes(addressHash(email, serverEnv.AUTH_HASH_KEY)),
        p_ip: ip,
        p_strict: !input.checkedForRobots,
      }),
    )
    if (gate === 'used_up') return no('used_up')
    // `quiet`: making a code would end the one the person already has.
    if (gate === 'ok') after(() => orDown('sending a code', () => sendCode(server, kind, email, input.next)))
    else if (gate !== 'quiet') unanswered('email_gate')
    return { ok: true }
  })
}

/** Runs after the answer, so its time and its faults tell nothing about the address. */
async function sendCode(
  server: Visit['server'],
  kind: 'sign_in' | 'sign_up' | 'reset',
  email: string,
  next: unknown,
): Promise<Result> {
  const make = async (type: 'magiclink' | 'recovery') => {
    const { data, error } = await server.auth.admin.generateLink({ type, email })
    if (type === 'recovery' && error?.code === 'user_not_found') return null
    return error ? unanswered('making a code', error) : data
  }

  let made = await make(kind === 'reset' ? 'recovery' : 'magiclink')
  // Somebody asked to reset the password of an address that has no account.
  if (!made) return { ok: true }

  const foreign = made.user.identities?.some(({ provider }) => provider !== 'email') ?? false
  if (!made.user.email_confirmed_at && foreign) {
    // A stranger can have prepared it with a provider that claims this address, and that identity would
    // survive the code (US3, scenario 8).
    const { error } = await server.auth.admin.deleteUser(made.user.id)
    if (error) unanswered('deleting an unconfirmed account', error)
    made = await make('magiclink')
  }
  if (!made) return { ok: true }

  const link = new URL('/auth/confirm', serverEnv.NEXT_PUBLIC_SITE_URL)
  link.searchParams.set('token', made.properties.hashed_token)
  link.searchParams.set('kind', kind)
  link.searchParams.set('next', returnPath(next, serverEnv.NEXT_PUBLIC_SITE_URL))
  // Only the mailbox hears that there was an account already.
  const emailKind = kind === 'sign_up' && made.user.email_confirmed_at ? 'account_exists' : kind
  const sent = await sendEmail(
    emailKind,
    email,
    { code: made.properties.email_otp, link: link.href },
    { key: `${emailKind}:${randomUUID()}`, userId: made.user.id },
  )
  if (sent === 'failed') logFault('sending a code')
  return { ok: true }
}

// App codes -------------------------------------------------------------------------------------------

/** The time step of an app code (RFC 6238). */
const stepNow = () => Math.floor(Date.now() / 30_000)

/**
 * Uses up a code that the service has just accepted. The service takes each code one step early and one step
 * late and does not say which step it was, and it would take the same code again. So the app rests until no code
 * that was good now can still be: this step, and then the two after it.
 */
async function useUp(server: Visit['server'], factorId: string): Promise<boolean> {
  const step = stepNow()
  for (const p_step of [step, step + 2]) {
    const fresh = await answerOf('use_app_code', server.rpc('use_app_code', { p_factor: factorId, p_step }))
    if (fresh !== true) return false
  }
  return true
}

/** One try with an app code, for whichever app of this admin it is from. `then` gets that app. */
async function tryAppCode<Why extends Reason>(
  visit: Visit,
  person: Person,
  code: string,
  then: (factorId: string) => Promise<Verdict<null, Why>>,
): Promise<{ ok: true } | Refusal<Why | 'wrong' | 'used' | 'paused' | 'down'>> {
  const token = digits(code)
  if (token.length !== 6) return no('wrong')
  const apps = await appsOf(visit, person)
  // A code of a resting app could be the one that was used. It is not tried, so it does not count either.
  const ready = apps.filter(({ last_step }) => (last_step ?? -1) < stepNow())
  if (ready.length === 0) return no('used')

  const tried = await attempt(
    visit,
    'app_code',
    { userId: person.id },
    async (): Promise<Verdict<null, Why | 'wrong' | 'used' | 'paused'>> => {
      for (const { factor_id: factorId } of ready) {
        const { error } = await visit.auth.mfa.challengeAndVerify({ factorId, code: token })
        if (!error) {
          return (await useUp(visit.server, factorId)) ? then(factorId) : { result: 'wrong', reason: 'used' }
        }
        const verdict = refusedBy('app_code', error, WRONG_APP_CODE, 'wrong')
        if (verdict.result !== 'wrong') return verdict
      }
      return { result: 'wrong', reason: ready.length < apps.length ? 'used' : 'wrong' }
    },
  )
  return tried.ok ? { ok: true } : tried
}
const WRONG_APP_CODE = ['mfa_verification_failed', 'mfa_challenge_expired']

/** The apps that count, the one used last first. */
const appsOf = async ({ server }: Visit, { id }: Person) =>
  (await answerOf(
    'admin_apps',
    server
      .from('admin_apps')
      .select('factor_id, last_step')
      .eq('user_id', id)
      .order('last_step', { ascending: false, nullsFirst: false }),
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

/**
 * `sign_in`: the second step after the password. `change`: a fresh code for one change to an admin, which must
 * follow within two minutes. An app rests for up to 90 seconds after each code (`used`).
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

    const tried = await tryAppCode<'password_first'>(visit, person, input.code, async (factorId) => {
      const done = signsIn
        ? await registers(visit, person, factorId)
        : (await answerOf(
            'record_fresh_code',
            visit.server.rpc('record_fresh_code', { p_session: person.sessionId, p_factor: factorId }),
          )) === true
      return done
        ? { result: 'ok', userId: person.id, value: null }
        : { result: 'refused', reason: 'password_first' }
    })
    return tried.ok ? { ok: true, access: await signedInAccess(visit) } : tried
  })
}

// The set-up of an admin --------------------------------------------------------------------------------

/** Within its hour the code can be given again, which starts the set-up over. */
export function giveSetupCode(
  code: string,
): Promise<
  Result<{ access: SignedIn }, 'wrong' | 'paused' | 'signed_out' | 'not_allowed' | 'password_first' | 'down'>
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
    return tried.ok ? { ok: true, access: await signedInAccess(visit) } : tried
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
      if (!(await useUp(server, app.factorId))) return unanswered('use_app_code')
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

// Passwords ---------------------------------------------------------------------------------------------

/**
 * Sets the password of the person who is signed in, signs every other device out and has them told. Without
 * `current` a code by email must have been given in this session in the last 15 minutes. An admin with code apps
 * also needs `appCode`. Call checkPassword() before a code is used up in the same form.
 */
export function setPassword(input: {
  password: string
  current?: string
  appCode?: string
}): Promise<
  Result<
    object,
    | PasswordFault
    | 'same'
    | 'wrong'
    | 'used'
    | 'paused'
    | 'current_needed'
    | 'code_needed'
    | 'app_code_needed'
    | 'signed_out'
    | 'down'
  >
> {
  return inSession('setting a password', async (visit, person) => {
    const { server, auth } = visit
    const fault = checkPassword(input.password, person.email)
    if (fault) return no(fault)
    const rows = await answerOf(
      'customers',
      server.from('customers').select('password_set_at, created_at').eq('id', person.id).limit(1),
    )
    const account = rows?.[0]

    if (input.current !== undefined) {
      const right = await checkCurrentPassword(visit, person, input.current)
      if (!right.ok) return right
    } else if (Date.now() - person.codeAt * 1000 > CODE_IS_FRESH_SECONDS * 1000) {
      return no(account?.password_set_at ? 'current_needed' : 'code_needed')
    }

    // Also when the session has given one before: whoever finds it open must not get the password too.
    if ((await appsOf(visit, person)).length > 0) {
      if (!input.appCode) return no('app_code_needed')
      const tried = await tryAppCode<never>(visit, person, input.appCode, async () => ({
        result: 'ok',
        userId: person.id,
        value: null,
      }))
      if (!tried.ok) return tried
    }

    const set = await attempt(
      visit,
      'password_set',
      { email: person.email, userId: person.id },
      async (event) => {
        const { error } = await auth.updateUser({
          password: input.password,
          ...(input.current === undefined ? {} : { current_password: input.current }),
        })
        if (!error) return { result: 'ok', userId: person.id, value: event }
        const reason = PASSWORD_REFUSED[error.code ?? '']
        return reason ? { result: 'refused', reason } : unanswered('setting a password', error)
      },
    )
    if (!set.ok) return set

    // The password is set; what fails from here on is only written down.
    const noted = await server
      .from('customers')
      .update({ password_set_at: new Date().toISOString() })
      .eq('id', person.id)
    if (noted.error) logFault('noting a password', { ...noted.error, status: noted.status })
    const registers =
      !account?.password_set_at && Date.now() - Date.parse(account?.created_at ?? '') < 60 * 60 * 1000
    if (!registers) {
      const told = await server.rpc('enqueue_job', {
        p_kind: 'password_changed',
        p_key: `password_changed:${set.value}`,
        p_payload: { user_id: person.id },
      })
      if (told.error) logFault('telling about a password', { ...told.error, status: told.status })
    }
    return { ok: true }
  })
}
const PASSWORD_REFUSED: Record<string, 'same' | 'common' | 'app_code_needed' | undefined> = {
  same_password: 'same',
  weak_password: 'common',
  insufficient_aal: 'app_code_needed',
}

/**
 * The service itself does not look at the current password in a session that an emailed code opened. So we sign
 * in with it on the side, under the limits for passwords, and end that session again.
 */
async function checkCurrentPassword(visit: Visit, person: Person, password: string) {
  const aside = asServer(visit.ip).auth
  return attempt(visit, 'password', { email: person.email, userId: person.id }, async () => {
    const { error } = await aside.signInWithPassword({ email: person.email, password })
    if (error) return refusedBy('password', error, WRONG_PASSWORD, 'wrong')
    await aside.signOut({ scope: 'local' }).catch(() => logFault('ending a session on the side'))
    return { result: 'right', value: null }
  })
}

// Google and Microsoft ------------------------------------------------------------------------------------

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

/** What the provider's answer at /auth/callback brings: `code`, or `error` with `error_code`. */
export function finishProvider(answer: {
  code?: string
  error?: string
  errorCode?: string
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
  return claims.success && [true, 1, 'true', '1'].some((yes) => yes === claims.data.custom_claims.xms_edov)
}

// Signing out -----------------------------------------------------------------------------------------------

/** `this` always works, also when the service is down: the browser forgets the session in any case. */
export async function signOut(scope: 'this' | 'others' | 'all'): Promise<Result<object, Reason>> {
  if (scope === 'this') {
    return orDown('signing out', async () => {
      const visit = await openVisit()
      await dropSession(visit)
      visit.forgetSession()
      visit.drop(STAY_COOKIE)
      visit.save()
      return { ok: true }
    })
  }
  return inSession('signing out everywhere', async (visit, person) => {
    const all = scope === 'all'
    const tried = await attempt(
      visit,
      'sign_out_everywhere',
      { userId: person.id },
      async () => {
        const { error } = await visit.auth.signOut({ scope: all ? 'global' : 'others' })
        if (error) return unanswered('signing out everywhere', error)
        return { result: 'ok', userId: person.id, value: null }
      },
      { dropMark: all },
    )
    if (!tried.ok) return tried
    if (all) visit.forgetSession()
    return { ok: true }
  })
}
