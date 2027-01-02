import 'server-only'
import { randomBytes, randomUUID } from 'node:crypto'
import { after } from 'next/server'
import { z } from 'zod'
import { appsOf, tryAppCode } from '@/lib/auth/admin-apps'
import { atLeast } from '@/lib/auth/at-least'
import { checkPassword } from '@/lib/auth/common-passwords'
import {
  type CodeKind,
  emailLink,
  LINK_COOKIE,
  newAddressLink,
  newAddressOf,
  pressedLink,
  signOutPerson,
} from '@/lib/auth/email-link'
import { normalEmail } from '@/lib/auth/normal-email'
import type { PasswordFault } from '@/lib/auth/password'
import { addressHash } from '@/lib/auth/seal'
import { asServer, serviceAnswers } from '@/lib/auth/service-client'
import { NOTE_COOKIE } from '@/lib/auth/note'
import { ADDRESS_COOKIE, STAY_COOKIE } from '@/lib/auth/session-cookies'
import { returnPath } from '@/lib/auth/sign-in-pages'
import type { Reason, Result, SignedIn } from '@/lib/auth/types'
import {
  accountOf,
  answerOf,
  accessOf,
  attempt,
  bytes,
  digits,
  dropSession,
  inSession,
  logFault,
  makeLink,
  no,
  openSession,
  openVisit,
  orDown,
  outOfPlace,
  type Person,
  type Refusal,
  refusedBy,
  unanswered,
  type Visit,
} from '@/lib/auth/visit'
import { serverEnv } from '@/lib/env/server'
import { sendEmail } from '@/lib/email/send'

// Signs people in with a password or a code, sets passwords and signs out (specs/006 research R2 to R7).
// Admins' app codes are in admin-apps.ts, Google and Microsoft in providers.ts. Call it from Server Actions and
// route handlers, which can write cookies. Nothing here throws for a wrong password, a limit or a service that
// is down: each function returns a reason. The pages turn reasons into sentences.

/** For how long a code from an email lets its person set a password without the current one. */
const CODE_IS_FRESH_SECONDS = 15 * 60
/** Every answer to a password takes at least this long, so that its time tells nothing (SC-003). */
const PASSWORD_ANSWER_MS = 600

// Ways in -------------------------------------------------------------------------------------------

/**
 * `access` is the next step: an admin is not in before verifyAppCode(). A visitor without a passed check against robots
 * (`checkedForRobots`) is `paused_visitor` after ten wrong passwords in an hour over all addresses, except in a browser
 * in which this person signed in before.
 */
export function signInWithPassword(input: {
  email: string
  password: string
  stay: boolean
  checkedForRobots: boolean
}): Promise<Result<{ access: SignedIn }, 'wrong' | 'paused' | 'paused_visitor' | 'down'>> {
  const signIn = async () => {
    const visit = await openVisit()
    const email = normalEmail(input.email)
    const userId = await accountOf(visit, email)
    return openSession(
      visit,
      'password',
      { email, userId },
      input.stay,
      async () => {
        const { data, error } = await visit.auth.signInWithPassword({ email, password: input.password })
        return error
          ? refusedBy('password', error, WRONG_PASSWORD, 'wrong')
          : { result: 'ok', userId: data.user.id, value: null }
      },
      { strict: !input.checkedForRobots },
    )
  }
  return atLeast(PASSWORD_ANSWER_MS, () => orDown('signing in with a password', signIn))
}
// The page must not say that an address waits for its confirmation or is banned: that would tell about it.
const WRONG_PASSWORD = ['invalid_credentials', 'email_not_confirmed', 'user_banned', 'validation_failed']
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

/**
 * Uses up the link that this browser opened (lib/auth/email-link.ts), so only after a press on our page. An old one
 * stays in the browser, for sendNewLink(). `link` comes from openedLink(), by the form: it must be the one shown.
 */
export function signInWithLink(input: {
  stay: boolean
  link: string
}): Promise<Result<{ access: SignedIn }, 'old_link' | 'other_link' | 'paused' | 'down'>> {
  return orDown('signing in with a link', async () => {
    const visit = await openVisit()
    const link = pressedLink(visit.cookie(LINK_COOKIE), input.link)
    if (link === 'other') return no('other_link')
    if (!link?.token || link.kind === 'new_address') return no('old_link')
    const { token } = link
    return openSession(visit, 'link', {}, input.stay, async () => {
      const { data, error } = await visit.auth.verifyOtp({ token_hash: token, type: 'email' })
      if (error) return refusedBy('link', error, OLD_CODE, 'old_link')
      if (!data.user) return unanswered('link')
      visit.drop(LINK_COOKIE)
      return { result: 'ok', userId: data.user.id, value: null }
    })
  })
}

// Codes by email --------------------------------------------------------------------------------------

/**
 * Sends a code and a link, and answers before it knows anything about the address: `ok` is the same for a known
 * address, an unknown one, and one whose limit is reached. `checkedForRobots` comes from robotCheckSettled(): when a
 * check against robots was due and not passed, half of the limits count.
 */
export function requestCode(
  kind: CodeKind,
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

/**
 * Another email like the one whose link this browser opened, on any device. Whoever holds the link can do this, and
 * no more: it goes to the same address, within the same limits. `email` is for the page that asks for the code.
 */
export function sendNewLink(input: {
  checkedForRobots: boolean
  link: string
}): Promise<
  Result<{ kind: CodeKind; email: string; next: string }, 'start_again' | 'other_link' | 'used_up' | 'down'>
> {
  return orDown('sending a new link', async () => {
    const link = pressedLink((await openVisit()).cookie(LINK_COOKIE), input.link)
    if (link === 'other') return no('other_link')
    if (!link || link.email === null || link.kind === 'new_address') return no('start_again')
    const { kind, email, next } = link
    const asked = await requestCode(kind, { email, next, checkedForRobots: input.checkedForRobots })
    return asked.ok ? { ok: true, kind, email, next } : asked
  })
}

/** Runs after the answer, so its time and its faults tell nothing about the address. */
async function sendCode(
  server: Visit['server'],
  kind: CodeKind,
  email: string,
  next: unknown,
): Promise<Result> {
  const made = await makeLink(server, kind === 'reset' ? 'recovery' : 'magiclink', email)
  // Somebody asked to reset the password of an address that has no account.
  if (!made) return { ok: true }

  // The service keeps the first code of a new address in another place than all later ones, and both would sign in
  // (research R2). This one takes the place of the first, and nobody hears of it. Never send it instead: it would
  // leave a password that a stranger set.
  if (!made.user.email_confirmed_at && made.properties.verification_type !== 'signup') {
    const { error } = await server.auth.admin.generateLink({
      type: 'signup',
      email,
      password: randomBytes(32).toString('base64url'),
    })
    // Confirmed meanwhile, which ended the first one too.
    if (error && error.code !== 'email_exists') unanswered('ending an older code', error)
  }

  const link = emailLink(made.properties.hashed_token, {
    email,
    kind,
    next: returnPath(next, serverEnv.NEXT_PUBLIC_SITE_URL),
  })
  // Only the mailbox hears that there was an account already.
  const emailKind = kind === 'sign_up' && made.user.email_confirmed_at ? 'account_exists' : kind
  const sent = await sendEmail(
    emailKind,
    email,
    { code: made.properties.email_otp, link },
    { key: `${emailKind}:${randomUUID()}`, userId: made.user.id },
  )
  if (sent === 'failed') logFault('sending a code')
  return { ok: true }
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
    | 'wrong_app_code'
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
      server.from('customers').select('password_set_at').eq('id', person.id).limit(1),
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
      const tried = await tryAppCode(visit, person, input.appCode)
      // `wrong` is the current password.
      if (!tried.ok) return tried.reason === 'wrong' ? no('wrong_app_code') : tried
    }

    const set = await attempt(
      visit,
      'password_set',
      { email: person.email, userId: person.id },
      async () => {
        const { error } = await auth.updateUser({
          password: input.password,
          ...(input.current === undefined ? {} : { current_password: input.current }),
        })
        if (!error) return { result: 'ok', userId: person.id, value: null }
        const reason = PASSWORD_REFUSED[error.code ?? '']
        return reason ? { result: 'refused', reason } : unanswered('setting a password', error)
      },
      { stands: true },
    )
    // The database notes the date, ends the marks of all browsers and has the person told (password_is_told).
    return set.ok ? { ok: true } : set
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

// Signing out -----------------------------------------------------------------------------------------------

/** `this` always works, also when the service is down: the browser forgets the session in any case. */
export async function signOut(scope: 'this' | 'others' | 'all'): Promise<Result<object, Reason>> {
  if (scope === 'this') {
    return orDown('signing out', async () => {
      const visit = await openVisit()
      await dropSession(visit)
      visit.forgetSession()
      visit.drop(STAY_COOKIE)
      visit.drop(ADDRESS_COOKIE)
      visit.drop(NOTE_COOKIE)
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

/** The press behind the link of an email (research R14), by anybody who has it. The link works until it ends. */
export function signOutEverywhere(input: { token: string }): Promise<Result<object, 'old_link' | 'down'>> {
  return orDown('signing out by a link', async () => {
    const userId = signOutPerson(input.token)
    if (!userId) return no('old_link')
    const { server } = await openVisit()
    await answerOf('sign_out_everywhere', server.rpc('sign_out_everywhere', { p_user: userId }))
    return { ok: true }
  })
}

// What staff do for a customer (FR-021) ------------------------------------------------------------------------

type NotStaff = 'signed_out' | 'not_allowed' | 'password_first' | 'down'

/** The address of a customer. Null for an admin, whom staff leave alone here, and for nobody. */
async function customerAddress({ server }: Visit, userId: string): Promise<string | null> {
  if (!z.uuid().safeParse(userId).success) return null
  const [customers, admins] = await Promise.all([
    answerOf('customers', server.from('customers').select('email').eq('id', userId)),
    answerOf('admin_users', server.from('admin_users').select('user_id').eq('user_id', userId)),
  ])
  return admins?.length ? null : (customers?.[0]?.email ?? null)
}

/** For an admin at work. `work` gets the present address of the customer. */
const forCustomer = <Answer extends Result>(
  step: string,
  userId: string,
  work: (visit: Visit, staff: Person, email: string) => Promise<Answer>,
) =>
  inSession(step, async (visit, staff): Promise<Answer | Refusal<NotStaff>> => {
    const fault = outOfPlace(await accessOf(visit), ['admin'])
    if (fault) return no(fault)
    const email = await customerAddress(visit, userId)
    return email ? work(visit, staff, email) : no('not_allowed')
  })

/** The email that the customer could ask for too, within the same limits. */
export function sendReset(input: {
  userId: string
}): Promise<Result<{ email: string }, 'used_up' | NotStaff>> {
  return forCustomer('sending a reset', input.userId, async (_visit, _staff, email) => {
    const asked = await requestCode('reset', { email, next: null, checkedForRobots: true })
    return asked.ok ? { ok: true as const, email } : asked
  })
}

/** Sends a link to the new address. Nothing changes before confirmNewAddress(). */
export function changeAddress(input: {
  userId: string
  newEmail: string
}): Promise<Result<object, 'taken' | 'same' | 'no_address' | NotStaff>> {
  const { userId } = input
  return forCustomer(
    'changing an address',
    userId,
    async (visit, staff, oldEmail): Promise<Result<object, 'taken' | 'same' | 'no_address'>> => {
      const newEmail = normalEmail(input.newEmail)
      if (!z.email().max(254).safeParse(newEmail).success) return no('no_address')
      if (newEmail === oldEmail) return no('same')
      if (await accountOf(visit, newEmail)) return no('taken')
      const link = newAddressLink({ userId, actorId: staff.id, oldEmail, newEmail })
      const key = `new_address:${randomUUID()}`
      const sent = await sendEmail('new_address', newEmail, { link }, { key, userId })
      return sent === 'failed' ? unanswered('sending a link to a new address') : { ok: true }
    },
  )
}

/**
 * The press in the new mailbox, tied to the link that the page showed (`link`, as in signInWithLink()). Signs nobody in;
 * every session of the customer ends. The link is over as soon as the address is no longer the one it began with.
 */
export function confirmNewAddress(input: {
  link: string
}): Promise<Result<{ email: string }, 'old_link' | 'other_link' | 'taken' | 'down'>> {
  return orDown('confirming a new address', async () => {
    const visit = await openVisit()
    const { server } = visit
    const link = pressedLink(visit.cookie(LINK_COOKIE), input.link)
    if (link === 'other') return no('other_link')
    const change = link && newAddressOf(link.token)
    if (!change || (await customerAddress(visit, change.userId)) !== change.oldEmail) return no('old_link')
    const { userId, actorId, oldEmail, newEmail } = change
    const staff = await answerOf(
      'admin_users',
      server.from('admin_users').select('user_id').eq('user_id', actorId).not('setup_done_at', 'is', null),
    )
    if (!staff?.length) return no('old_link')

    const setTo = (email: string) => server.auth.admin.updateUserById(userId, { email, email_confirm: true })
    const { error } = await setTo(newEmail)
    if (error) {
      logFault('setting an address', error)
      // A taken address looks like any other fault.
      const holder = await accountOf(visit, newEmail)
      if (holder && holder !== userId) return no('taken')
      // Perhaps only the answer was lost: the next step refuses an address that is not set.
    }
    const finished = await server.rpc('change_customer_email', {
      p_user: userId,
      p_actor: actorId,
      p_old_address: oldEmail,
    })
    if (finished.error) {
      // Or the old ways in would stay, and nobody would be told. The link then works again.
      const { error: left } = await setTo(oldEmail)
      if (left) logFault('taking a new address back', left)
      return unanswered('change_customer_email', finished.error)
    }
    return { ok: true, email: newEmail }
  })
}
