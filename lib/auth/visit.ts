import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { z } from 'zod'
import { describeDevice } from '@/lib/auth/device'
import { addressHash } from '@/lib/auth/seal'
import { addressOf, asPerson, asServer, authOfBrowser } from '@/lib/auth/service-client'
import { type CookieChange, forgetSession } from '@/lib/auth/session'
import {
  type Cookie,
  isDown,
  isSessionCookie,
  privateCookie,
  STAY_COOKIE,
  stayCookie,
} from '@/lib/auth/session-cookies'
import { type Access, accessSchema, type Reason, type Result, type SignedIn } from '@/lib/auth/types'
import { serverEnv } from '@/lib/env/server'

// What every way of signing in shares: the request of one browser, the limits, and how faults become reasons.
// Only for lib/auth/service.ts, admin-apps.ts and providers.ts: it holds a client with the secret key.

export type Provider = 'google' | 'azure'
type TryKind =
  | 'password'
  | 'code'
  | 'link'
  | Provider
  | 'apple'
  | 'app_code'
  | 'setup_code'
  | 'password_set'
  | 'sign_out_everywhere'

const MARK_COOKIE = 'eg-browser'
const MARK_SECONDS = 400 * 86_400

// Faults --------------------------------------------------------------------------------------------

type Fault = { status?: number; code?: string } | null | undefined

/** The service or the database could not do its part. */
class Unanswered extends Error {}

/** Names the step and the kind of fault. A message could hold an address, so it never gets here (FR-025). */
export function logFault(step: string, fault?: unknown) {
  const { code, status, name } = (fault ?? {}) as { code?: unknown; status?: unknown; name?: unknown }
  const kind = [code, name].find((word) => typeof word === 'string' && /^\w{1,60}$/.test(word))
  const number = typeof status === 'number' ? String(status) : ''
  console.error(`Sign-in: ${step} failed (${[number, kind].filter(Boolean).join(' ') || 'no answer'})`)
}

export function unanswered(step: string, fault?: unknown): never {
  logFault(step, fault)
  throw new Unanswered(step)
}

/** What a database function returned. */
export async function answerOf<Data>(
  step: string,
  call: PromiseLike<{ data: Data; error: Fault; status: number }>,
) {
  const { data, error, status } = await call
  return error ? unanswered(step, { ...error, status }) : data
}

/** Everything that is not foreseen becomes `down`. */
export async function orDown<Answer extends Result>(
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

export type Refusal<Why extends Reason> = { ok: false; reason: Why }
export const no = <Why extends Reason>(reason: Why): Refusal<Why> => ({ ok: false, reason })

// The visit -----------------------------------------------------------------------------------------

export type Person = { id: string; email: string; sessionId: string; codeAt: number }

const claimsSchema = z.object({
  sub: z.uuid(),
  session_id: z.uuid(),
  email: z.string().default(''),
  amr: z.array(z.object({ method: z.string(), timestamp: z.number() })).default([]),
})

// The generated types do not know that these arguments may be null.
const orNull = (value: string | null) => value as string
/** PostgREST takes bytes as this text. */
export const bytes = (value: Buffer) => `\\x${value.toString('hex')}`

/**
 * One request of one browser. What the service says about the session is held back until save(): a session that
 * we refuse in the end never reaches the browser.
 */
export async function openVisit() {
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
export type Visit = Awaited<ReturnType<typeof openVisit>>

/** Who is signed in in this browser, checked by the signature of the token. */
export async function personOf({ auth }: Visit): Promise<Person | null> {
  const { data, error } = await auth.getClaims()
  if (isDown(error)) unanswered('reading the session', error)
  const claims = claimsSchema.safeParse(data?.claims)
  if (!claims.success) return null
  const { sub: id, email, session_id: sessionId, amr } = claims.data
  const codes = amr.filter(({ method }) => method === 'otp').map(({ timestamp }) => timestamp)
  return { id, email, sessionId, codeAt: Math.max(0, ...codes) }
}

/** The next step of the person who is signed in, asked with their own token. */
export async function accessOf({ auth }: Visit): Promise<Access> {
  // eslint-disable-next-line no-restricted-properties -- only fetches the token; the database checks it
  const { data } = await auth.getSession()
  if (!data.session) return 'none'
  const access = await answerOf('my_access', asPerson(data.session.access_token).rpc('my_access'))
  return accessSchema.safeParse(access).data ?? unanswered('my_access')
}

export async function signedInAccess(visit: Visit): Promise<SignedIn> {
  const access = await accessOf(visit)
  return access === 'none' ? unanswered('opening the session') : access
}

/** Ends a session that we refuse, also at the service. */
export async function dropSession({ auth }: Visit) {
  await auth.signOut({ scope: 'local' }).catch(() => logFault('ending a refused session'))
}

// Accounts ------------------------------------------------------------------------------------------

/** The account of a confirmed address. An address without one goes the same way through the limits. */
export async function accountOf({ server }: Visit, email: string): Promise<string | null> {
  const rows = await answerOf('customers', server.from('customers').select('id').eq('email', email).limit(1))
  return rows?.[0]?.id ?? null
}

/**
 * A link and a code for this address, which end the ones before. Makes the account when there is none, except for a
 * `recovery`: null. Whoever holds the answer can sign in, so it goes to the mailbox or is used up at once.
 */
export async function makeLink(server: Visit['server'], type: 'magiclink' | 'recovery', email: string) {
  const make = async (type: 'magiclink' | 'recovery') => {
    const { data, error } = await server.auth.admin.generateLink({ type, email })
    if (type === 'recovery' && error?.code === 'user_not_found') return null
    return error ? unanswered('making a code', error) : data
  }
  const made = await make(type)
  const foreign = made?.user.identities?.some(({ provider }) => provider !== 'email') ?? false
  if (!made || made.user.email_confirmed_at || !foreign) return made
  // A stranger can have prepared it with a provider that claims this address, and that identity would
  // survive the code (US3, scenario 8).
  const { error } = await server.auth.admin.deleteUser(made.user.id)
  if (error) unanswered('deleting an unconfirmed account', error)
  return make('magiclink')
}

// Tries ---------------------------------------------------------------------------------------------

export type Verdict<Value = unknown, Why extends Reason = Reason> =
  | { result: 'ok'; userId: string; value: Value }
  /** Right, but no sign-in: closed as `refused`, so that the history and the emails do not call it one. */
  | { result: 'right'; value: Value }
  /** `refused`: neither right nor wrong. Only `wrong` counts for a pause. */
  | { result: 'wrong' | 'refused'; reason: Why }
type ValueOf<Given extends Verdict> = Extract<Given, { value: unknown }>['value']
type ReasonOf<Given extends Verdict> = Extract<Given, { reason: Reason }>['reason']

type Pause<Strict extends boolean> = 'paused' | (Strict extends true ? 'paused_visitor' : never)

/**
 * Asks the limits, lets `judge` decide, and closes the try, also after a fault: an open one counts as wrong.
 * A success that cannot be written down is none, unless it `stands`: what was done cannot be undone.
 * `strict`: a password of a visitor who passed no check against robots, who can try only a few addresses.
 */
export async function attempt<Given extends Verdict, Strict extends boolean = false>(
  visit: Visit,
  kind: TryKind,
  who: { email?: string; userId?: string | null },
  judge: () => Promise<Given>,
  {
    dropMark = false,
    stands = false,
    strict,
  }: { dropMark?: boolean; stands?: boolean; strict?: Strict } = {},
): Promise<{ ok: true; value: ValueOf<Given> } | Refusal<ReasonOf<Given> | Pause<Strict> | 'down'>> {
  const { server } = visit
  const rows = await answerOf(
    'sign_in_gate',
    server.rpc('sign_in_gate', {
      p_kind: kind,
      p_address_hash: orNull(who.email ? bytes(addressHash(who.email, serverEnv.AUTH_HASH_KEY)) : null),
      p_user_id: orNull(who.userId ?? null),
      p_ip: visit.ip,
      p_mark_hash: visit.markHash,
      p_strict: strict ?? false,
    }),
  )
  const gate = z
    .tuple([z.object({ decision: z.enum(['ok', 'paused', 'paused_visitor']), event_id: z.number() })])
    .safeParse(rows)
  if (!gate.success) return unanswered('sign_in_gate')
  const [{ decision, event_id: eventId }] = gate.data
  // Only a strict try gets the second one.
  if (decision !== 'ok') return no(decision as Pause<Strict>)

  let verdict: Verdict<ValueOf<Given>, ReasonOf<Given> | 'down'>
  try {
    verdict = (await judge()) as Verdict<ValueOf<Given>, ReasonOf<Given>>
  } catch (error) {
    if (!(error instanceof Unanswered)) logFault(kind, error)
    verdict = { result: 'refused', reason: 'down' }
  }

  const close = () =>
    server.rpc('sign_in_result', {
      p_event_id: eventId,
      p_result: verdict.result === 'right' ? 'refused' : verdict.result,
      p_user_id: orNull(verdict.result === 'ok' ? verdict.userId : null),
      p_device: visit.device,
      p_mark_hash: orNull(dropMark ? null : visit.markHash),
    })
  let closed = await close()
  // Closing also gives this browser its mark again. Closing twice changes nothing.
  if (closed.error && stands && verdict.result === 'ok') closed = await close()
  if (closed.error) logFault('sign_in_result', { ...closed.error, status: closed.status })

  if ('reason' in verdict) return no(verdict.reason)
  if (closed.error && !stands) return no('down')
  if (verdict.result === 'ok' && !dropMark) visit.keepMark()
  return { ok: true, value: verdict.value }
}

/** What a refusal of the service means for the try. Anything but `wrong` is a fault and counts for nothing. */
export function refusedBy<Why extends Reason>(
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
export async function openSession<Why extends Reason, Strict extends boolean = false>(
  visit: Visit,
  kind: TryKind,
  who: { email?: string; userId?: string | null },
  stay: boolean,
  judge: () => Promise<Verdict<null, Why>>,
  { strict }: { strict?: Strict } = {},
): Promise<Result<{ access: SignedIn }, Why | Pause<Strict> | 'down'>> {
  // Not before there is a new session: the browser may still hold an older one, which stays.
  let opened = false
  const tried = await attempt(
    visit,
    kind,
    who,
    async () => {
      const verdict = await judge()
      if ('reason' in verdict) return verdict
      opened = true
      return { ...verdict, value: await signedInAccess(visit) }
    },
    { strict },
  )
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
export function inSession<Answer extends Result>(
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
export function outOfPlace(access: Access, wanted: Access[]) {
  if (wanted.includes(access)) return null
  return access === 'none' ? 'signed_out' : access === 'customer' ? 'not_allowed' : 'password_first'
}

/** What is left of a typed code without spaces and dashes. */
export const digits = (code: string) => code.replace(/\D/g, '')
