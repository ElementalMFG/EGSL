'use server'

import { refresh } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { readAccess, requireAdmin, requireUser } from '@/lib/auth/access'
import { addedApps } from '@/lib/auth/added-apps'
import {
  confirmApp,
  giveSetupCode as checkSetupCode,
  removeApp,
  startApp,
  verifyAppCode,
} from '@/lib/auth/admin-apps'
import { askedAddress, forgetAddress, keepAddress } from '@/lib/auth/asked-address'
import { BLOCKED, sendsNoCookies } from '@/lib/auth/blocked-cookies'
import { checkPassword } from '@/lib/auth/common-passwords'
import { type CodeKind, openedLink } from '@/lib/auth/email-link'
import {
  type AddAppState,
  type AdminState,
  type AskEmailState,
  type ChangeEmailState,
  type CodeState,
  type DoneState,
  type EmailCodeState,
  type FormState,
  type LinkState,
  type NameState,
  type NewAddressState,
  type NewApp,
  type NewPasswordState,
  type PasswordState,
  type RegisterState,
  type RemoveAppState,
  SAYS,
  type SendAgainState,
  type SendResetState,
  type SignInState,
  type SignOutLinkState,
} from '@/lib/auth/form-state'
import { normalEmail } from '@/lib/auth/normal-email'
import { type Note, NOTE_COOKIE, NOTE_SECONDS } from '@/lib/auth/note'
import { PASSWORD_MESSAGES } from '@/lib/auth/password'
import { startProvider } from '@/lib/auth/providers'
import { smallQrCode } from '@/lib/auth/qr-picture'
import { passedRobotCheck, robotCheckSettled, showsRobotCheck } from '@/lib/auth/robots'
import {
  changeAddress,
  confirmNewAddress,
  requestCode,
  sendNewLink,
  sendReset,
  setPassword,
  signInWithCode,
  signInWithLink,
  signInWithPassword,
  signOut,
  signOutEverywhere,
} from '@/lib/auth/service'
import { privateCookie } from '@/lib/auth/session-cookies'
import { pageAfter, returnPath, signInAddress } from '@/lib/auth/sign-in-pages'
import type { Reason, SignedIn } from '@/lib/auth/types'
import { clientEnv } from '@/lib/env/client'
import { createServerSupabase } from '@/lib/supabase/server'

// What the forms of signing in and of the Team page send (specs/006 contracts/pages.md). Each action returns the
// next state of its form, or leads to another page. The state that comes in was in the browser, so it is checked
// like every other value.

// Parts ---------------------------------------------------------------------------------------------

/** Everything typed is cut off somewhere, far above what anybody types. */
const typed = (missing: string) => z.string(missing).trim().min(1, missing).max(1000, missing)
const password = z.string(SAYS.passwordMissing).min(1, SAYS.passwordMissing).max(1000, SAYS.wrongPassword)
const email = z.string(SAYS.emailMissing).trim().max(320, SAYS.emailMissing).pipe(z.email(SAYS.emailMissing))
const appCode = typed(SAYS.appCodeMissing)
const appName = z.string(SAYS.nameMissing).trim().min(1, SAYS.nameMissing).max(40, SAYS.nameLong)
const newApp: z.ZodType<NewApp> = z.object({
  name: z.string().max(40),
  // Nothing but the picture that the service drew.
  qrCode: z.string().startsWith('data:image/svg+xml').max(200_000),
  secret: z.string().regex(/^[A-Z2-7]{16,64}$/),
})

/** The first sentence for each field. */
function faultsOf<Field extends string>(error: z.ZodError<Record<Field, unknown>>) {
  const faults: Partial<Record<Field, string>> = {}
  for (const { path, message } of error.issues) faults[path[0] as Field] ??= message
  return faults
}
const fieldsOf = (form: FormData) => Object.fromEntries(form) as Record<string, unknown>
const textOf = (value: unknown) => (typeof value === 'string' ? value.slice(0, 1000) : '')

const SITE = clientEnv.NEXT_PUBLIC_SITE_URL
const TEAM = '/admin/team'
type Step = '/login' | '/login/admin' | '/signup' | '/reset-password'
const signInPage = (step: Step, next: unknown) =>
  signInAddress(step, typeof next === 'string' ? next : null, SITE)
/** The page to return to, before it is kept or sent. Null when there is none, or it is not for that. */
function nextIn({ next }: Record<string, unknown>): string | null {
  const path = returnPath(next, SITE)
  // What is refused becomes the account page.
  return path === '/customer' && next !== path ? null : path
}
/** The same page with its next part: the code of an email, a new password, or that the account was there already. */
function nextPart(page: '/signup' | '/reset-password', part: 'code' | 'new' | 'known', next: unknown) {
  const address = signInPage(page, next)
  return `${address}${address.includes('?') ? '&' : '?'}step=${part}`
}
/** The next page says it once. "Close" clears it there, so scripts may reach it: it only picks a fixed sentence. */
const leaveNote = async (note: Note) =>
  (await cookies()).set(NOTE_COOKIE, note, { ...privateCookie(NOTE_SECONDS), httpOnly: false })
const goOn = (access: SignedIn, next: unknown): never => redirect(pageAfter(access, next, SITE))

/** When the session does not fit the form any more, its page knows the right step. */
function beginAgain(reason: Reason, next: unknown) {
  if (reason === 'signed_out') redirect(signInPage('/login', next))
  if (reason === 'password_first' || reason === 'not_allowed') redirect(signInPage('/login/admin', next))
}

/** The sentence beside the field of a code, or undefined when it is not about the code. */
const aboutCode = (reason: Reason) =>
  (
    ({
      wrong: SAYS.wrongCode,
      used: SAYS.usedCode,
      paused: SAYS.pausedCode,
      code_ended: SAYS.endedCode,
    }) as Partial<Record<Reason, string>>
  )[reason]

// Signing in ----------------------------------------------------------------------------------------

/** Part of every answer, because the check must stay on the page while somebody corrects a field. */
const robots = async () => ((await showsRobotCheck()) ? { robotCheck: true } : {})

/** Nobody asked for an email in this browser, or too long ago, or it brings back no cookie at all. */
const askFirst = async (page: Step): Promise<never> => redirect((await sendsNoCookies()) ? BLOCKED : page)

const BESIDE_PASSWORD = {
  wrong: SAYS.wrongPassword,
  paused: SAYS.pausedPassword,
  paused_visitor: SAYS.pausedVisitor,
}
const aboutPassword = (reason: keyof typeof BESIDE_PASSWORD | 'down') =>
  reason === 'down' ? { problem: SAYS.down } : { faults: { password: BESIDE_PASSWORD[reason] } }
const aboutEmail = (reason: 'used_up' | 'down') => ({
  problem: reason === 'down' ? SAYS.down : SAYS.usedUp,
})

/** Leads to Google or Microsoft, which lead back to /auth/callback. */
async function leadToProvider(fields: Record<string, unknown>): Promise<FormState> {
  const provider = z.enum(['google', 'azure']).safeParse(fields.provider)
  if (!provider.success) return { problem: SAYS.down }
  const started = await startProvider(provider.data, {
    next: nextIn(fields),
    stay: fields.stay !== undefined,
  })
  return started.ok ? redirect(started.url) : { problem: SAYS.down }
}

/** The buttons of Google and Microsoft where they have a form of their own: `provider` says which. */
export async function continueWith(_: FormState, form: FormData): Promise<FormState> {
  return leadToProvider(fieldsOf(form))
}

/**
 * The form of `/login`, with a button for each way in: the password, an email with a code (`way=email`), or another
 * account (`provider`).
 */
export async function signIn(_: SignInState, form: FormData): Promise<SignInState> {
  const fields = fieldsOf(form)
  const typed = { email: textOf(fields.email), stay: fields.stay !== undefined }
  // Or cookies are blocked. /auth/cookies finds out, after the step that sends the first ones.
  const isFirst = await sendsNoCookies()
  const no = async (said: SignInState) => ({ ...typed, ...said, ...(await robots()) })

  if (fields.provider !== undefined) return no(await leadToProvider(fields))
  if (fields.way === 'email') {
    const given = z.object({ email }).safeParse(fields)
    if (!given.success) return no({ faults: faultsOf(given.error) })
    const next = nextIn(fields)
    const checkedForRobots = await robotCheckSettled(form)
    const asked = await requestCode('sign_in', { ...given.data, next, checkedForRobots })
    if (!asked.ok) return no(aboutEmail(asked.reason))
    await keepAddress('sign_in', { ...given.data, next, stay: typed.stay })
    redirect(isFirst ? '/auth/cookies?step=code' : '/login/code')
  }

  const given = z.object({ email, password }).safeParse(fields)
  if (!given.success) return no({ faults: faultsOf(given.error) })
  const checkedForRobots = await passedRobotCheck(form)
  const result = await signInWithPassword({ ...given.data, stay: typed.stay, checkedForRobots })
  if (!result.ok) return no(aboutPassword(result.reason))
  if (isFirst) {
    redirect(`/auth/cookies?${new URLSearchParams({ next: textOf(fields.next) })}`)
  }
  return goOn(result.access, fields.next)
}

/** Where each kind of email is asked for. */
const ASKED_ON: Record<CodeKind, Step> = {
  sign_in: '/login',
  sign_up: '/signup',
  reset: '/reset-password',
}
const kindOf = (value: unknown): CodeKind => (value === 'sign_up' || value === 'reset' ? value : 'sign_in')

/** The code from an email, for the address that this browser asked with. */
async function signInWithEmailed(kind: CodeKind, form: FormData, stay: boolean) {
  const asked = await askedAddress(kind)
  if (!asked) return askFirst(ASKED_ON[kind])
  const no = (said: CodeState) => ({ ok: false as const, said })
  const given = z.object({ code: typed(SAYS.emailCodeMissing) }).safeParse(fieldsOf(form))
  if (!given.success) return no({ faults: faultsOf(given.error) })
  const result = await signInWithCode({ email: asked.email, code: given.data.code, stay })
  if (result.ok) {
    await forgetAddress()
    return { ok: true as const, access: result.access, next: asked.next }
  }
  const code = aboutCode(result.reason)
  return no(code ? { faults: { code } } : { problem: SAYS.down })
}

export async function giveEmailCode(_: EmailCodeState, form: FormData): Promise<EmailCodeState> {
  const stay = form.has('stay')
  const given = await signInWithEmailed('sign_in', form, stay)
  return given.ok ? goOn(given.access, given.next) : { stay, ...given.said }
}

/** The same email once more: `kind` says which, and is missing for signing in. */
export async function sendCodeAgain(_: SendAgainState, form: FormData): Promise<SendAgainState> {
  const kind = kindOf(form.get('kind'))
  const asked = await askedAddress(kind)
  if (!asked) return askFirst(ASKED_ON[kind])
  const { email: address, next, stay } = asked
  const checkedForRobots = await robotCheckSettled(form)
  const result = await requestCode(kind, { email: address, next, checkedForRobots })
  if (!result.ok) return { ...aboutEmail(result.reason), ...(await robots()) }
  await keepAddress(kind, { email: address, next, stay })
  return { sent: true, ...(await robots()) }
}

/** The press on the page of the link, which uses it up. */
export async function confirmLink(_: LinkState, form: FormData): Promise<LinkState> {
  const fields = fieldsOf(form)
  const stay = fields.stay !== undefined
  // Before the press: a link that worked is gone afterwards.
  const opened = await openedLink()
  const result = await signInWithLink({ stay, link: textOf(fields.link) })
  if (result.ok) {
    await forgetAddress()
    await leaveNote('link')
    if (opened?.kind === 'reset') redirect(nextPart('/reset-password', 'new', opened.next))
    return goOn(result.access, opened?.next)
  }
  if (result.reason === 'old_link') return { stay, old: true }
  if (result.reason === 'other_link') return { stay, problem: SAYS.otherLink }
  return { stay, problem: aboutCode(result.reason) ?? SAYS.down }
}

/** Another email like the one whose link is old. */
export async function sendLinkAgain(_: FormState, form: FormData): Promise<FormState> {
  const link = textOf(fieldsOf(form).link)
  const result = await sendNewLink({ checkedForRobots: await robotCheckSettled(form), link })
  if (!result.ok) {
    if (result.reason === 'start_again') redirect('/login')
    if (result.reason === 'other_link') return { problem: SAYS.otherLink }
    return aboutEmail(result.reason)
  }
  const { kind, email: address, next } = result
  const isReset = kind === 'reset'
  // To finish a registration, its code is enough: nothing was typed yet that could be lost.
  await keepAddress(isReset ? 'reset' : 'sign_in', { email: address, next, stay: false })
  redirect(isReset ? nextPart('/reset-password', 'code', null) : '/login/code')
}

/** For an admin who is signed in without a password, or whose time is over. */
export async function giveAdminPassword(_: PasswordState, form: FormData): Promise<PasswordState> {
  const fields = fieldsOf(form)
  const given = z.object({ password }).safeParse(fields)
  if (!given.success) return { faults: faultsOf(given.error), ...(await robots()) }
  const { access, person } = await readAccess()
  if (access === 'down') return { problem: SAYS.down }
  if (!person) redirect(signInPage('/login', fields.next))
  const result = await signInWithPassword({
    email: person.email,
    ...given.data,
    stay: false,
    checkedForRobots: await passedRobotCheck(form),
  })
  return result.ok
    ? goOn(result.access, fields.next)
    : { ...aboutPassword(result.reason), ...(await robots()) }
}

// Registering and a new password ------------------------------------------------------------------------

/** The first part of /signup and /reset-password. The answer is the same for every address (FR-013). */
async function askWith(kind: CodeKind, page: '/signup' | '/reset-password', form: FormData) {
  const fields = fieldsOf(form)
  const no = async (said: AskEmailState): Promise<AskEmailState> => ({
    email: textOf(fields.email),
    ...said,
    ...(await robots()),
  })
  const given = z.object({ email }).safeParse(fields)
  if (!given.success) return no({ faults: faultsOf(given.error) })
  const next = nextIn(fields)
  const checkedForRobots = await robotCheckSettled(form)
  const asked = await requestCode(kind, { ...given.data, next, checkedForRobots })
  if (!asked.ok) return no(aboutEmail(asked.reason))
  await keepAddress(kind, { ...given.data, next, stay: false })
  redirect(nextPart(page, 'code', next))
}

export async function askToSignUp(_: AskEmailState, form: FormData): Promise<AskEmailState> {
  return askWith('sign_up', '/signup', form)
}

export async function askToReset(_: AskEmailState, form: FormData): Promise<AskEmailState> {
  return askWith('reset', '/reset-password', form)
}

// What the database refuses in these texts (customers_name_is_readable and its neighbours): characters that break or
// turn the line, and letters that show nothing.
const UNREADABLE = /[\p{Cc}\p{Bidi_Control}\u2028\u2029\u115f\u1160\u2800\u3164\uffa0]/gu
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u
const cleaned = (value: unknown) => {
  const text = typeof value === 'string' ? value.replace(UNREADABLE, ' ').replace(/\s+/g, ' ').trim() : ''
  return VISIBLE.test(text) ? text : ''
}
const ownName = z.preprocess(cleaned, z.string().min(1, SAYS.ownNameMissing).max(120, SAYS.ownNameLong))
const optional = (rule: z.ZodString) => z.preprocess((value) => cleaned(value) || null, z.nullable(rule))
const newPassword = z
  .string(SAYS.newPasswordMissing)
  .min(1, SAYS.newPasswordMissing)
  .max(1000, PASSWORD_MESSAGES.long)
const registration = z.object({
  code: typed(SAYS.emailCodeMissing),
  name: ownName,
  password: newPassword,
  phone: optional(z.string().min(5, SAYS.phoneWrong).max(40, SAYS.phoneWrong)),
  company: optional(z.string().max(120, SAYS.companyLong)),
})

/** The second part of /signup, in one press. Everything is checked before the code is used up. */
export async function register(_: RegisterState, form: FormData): Promise<RegisterState> {
  const fields = fieldsOf(form)
  const kept = {
    name: textOf(fields.name),
    phone: textOf(fields.phone),
    company: textOf(fields.company),
    news: fields.news !== undefined,
  }
  const asked = await askedAddress('sign_up')
  if (!asked) return askFirst('/signup')
  const given = registration.safeParse(fields)
  const weak = typeof fields.password === 'string' && checkPassword(fields.password, asked.email)
  const faults: RegisterState['faults'] = {
    ...(weak ? { password: PASSWORD_MESSAGES[weak] } : {}),
    ...(given.success ? {} : faultsOf(given.error)),
  }
  if (!given.success || weak) return { ...kept, faults }

  const { code, password: chosen, ...details } = given.data
  const result = await signInWithCode({ email: asked.email, code, stay: false })
  if (!result.ok) {
    const fault = aboutCode(result.reason)
    return { ...kept, ...(fault ? { faults: { code: fault } } : { problem: SAYS.down }) }
  }
  await forgetAddress()
  if (result.hadAccount) redirect(nextPart('/signup', 'known', asked.next))
  await leaveNote('registered')

  // With their own token, so the database lets them change no row but theirs.
  const supabase = await createServerSupabase()
  const { error } = await supabase
    .from('customers')
    .update({ ...details, ...(kept.news ? { news_consent_at: new Date().toISOString() } : {}) })
    .eq('email', normalEmail(asked.email))
  // They are in all the same, and the account page asks for a name that is missing.
  if (error) console.error(`Registering: keeping the details failed (${error.code})`)
  const set = await setPassword({ password: chosen })
  // The code is used up, but for some minutes it still allows a password.
  if (!set.ok) redirect(nextPart('/reset-password', 'new', asked.next))
  return goOn(result.access, asked.next)
}

/** The second part of /reset-password. */
export async function giveResetCode(_: CodeState, form: FormData): Promise<CodeState> {
  const given = await signInWithEmailed('reset', form, false)
  return given.ok ? redirect(nextPart('/reset-password', 'new', given.next)) : given.said
}

/** What setPassword() says, beside its field. */
function aboutNewPassword(reason: Reason): NewPasswordState {
  switch (reason) {
    case 'short':
    case 'long':
    case 'common':
    case 'address':
      return { faults: { password: PASSWORD_MESSAGES[reason] } }
    case 'same':
      return { faults: { password: SAYS.samePassword } }
    case 'wrong':
      return { faults: { current: SAYS.wrongCurrent } }
    case 'wrong_app_code':
      return { faults: { appCode: SAYS.wrongCode } }
    case 'used':
      return { faults: { appCode: SAYS.usedCode } }
    case 'app_code_needed':
      return { faults: { appCode: SAYS.appCodeMissing } }
    case 'paused':
      // The password or the app code: both have the same pause.
      return { problem: SAYS.pausedCode }
    case 'code_needed':
    case 'current_needed':
      return { problem: SAYS.codeTooOld }
    default:
      return { problem: SAYS.tryLater }
  }
}
/** Only admins have the field. */
const appCodeIn = (fields: Record<string, unknown>) => {
  const code = textOf(fields.appCode).trim()
  return code ? { appCode: code } : {}
}

/** The last part of /reset-password, for who gave a code or pressed a link a moment ago. */
export async function setNewPassword(_: NewPasswordState, form: FormData): Promise<NewPasswordState> {
  const { id } = await requireUser()
  const fields = fieldsOf(form)
  // An old tab can still name somebody who has signed out. `person` is whom the page named.
  if (fields.person !== id) return { problem: SAYS.otherPerson }
  const given = z.object({ password: newPassword }).safeParse(fields)
  if (!given.success) return { faults: faultsOf(given.error) }
  const result = await setPassword({ password: given.data.password, ...appCodeIn(fields) })
  if (!result.ok) {
    if (result.reason === 'signed_out') redirect(signInPage('/reset-password', fields.next))
    return aboutNewPassword(result.reason)
  }
  const { access, person } = await readAccess()
  if (!person) redirect(signInPage('/login', fields.next))
  await leaveNote('password')
  return goOn(access, fields.next)
}

// The account page --------------------------------------------------------------------------------------

const ACCOUNT = '/customer'

export async function saveName(_: NameState, form: FormData): Promise<NameState> {
  const { id } = await requireUser()
  const fields = fieldsOf(form)
  const given = z.object({ name: ownName }).safeParse(fields)
  if (!given.success) return { name: textOf(fields.name), faults: faultsOf(given.error) }
  const { name } = given.data
  const supabase = await createServerSupabase()
  const { error } = await supabase.from('customers').update({ name }).eq('id', id)
  if (error) return { name, problem: SAYS.tryLater }
  refresh()
  return { name, saved: true }
}

/** Somebody without a password sets their first one on /reset-password, after an email. */
export async function changePassword(_: NewPasswordState, form: FormData): Promise<NewPasswordState> {
  await requireUser()
  const fields = fieldsOf(form)
  const given = z.object({ current: password, password: newPassword }).safeParse(fields)
  if (!given.success) return { faults: faultsOf(given.error) }
  const result = await setPassword({ ...given.data, ...appCodeIn(fields) })
  if (!result.ok) {
    beginAgain(result.reason, ACCOUNT)
    return aboutNewPassword(result.reason)
  }
  refresh()
  return { done: true }
}

export async function signOutElsewhere(): Promise<DoneState> {
  await requireUser()
  const result = await signOut('others')
  if (result.ok) return { done: true }
  beginAgain(result.reason, ACCOUNT)
  return { problem: SAYS.tryLater }
}

// The two links that are ours ----------------------------------------------------------------------------

/** The press on /auth/signed-out-everywhere. This browser stays as it is, whoever is signed in. */
export async function signOutByLink(_: SignOutLinkState, form: FormData): Promise<SignOutLinkState> {
  const result = await signOutEverywhere({ token: textOf(form.get('token')) })
  if (result.ok) return { done: true }
  return result.reason === 'old_link' ? { old: true } : { problem: SAYS.tryLater }
}

/** The press on /auth/confirm for a new address. It signs nobody in. */
export async function confirmAddress(_: NewAddressState, form: FormData): Promise<NewAddressState> {
  const result = await confirmNewAddress({ link: textOf(form.get('link')) })
  if (result.ok) return { done: result.email }
  if (result.reason === 'old_link') return { old: true }
  if (result.reason === 'other_link') return { problem: SAYS.otherLink }
  return { problem: result.reason === 'taken' ? SAYS.takenAddress : SAYS.tryLater }
}

// The steps of an admin ------------------------------------------------------------------------------------

export async function giveSetupCode(_: CodeState, form: FormData): Promise<CodeState> {
  const fields = fieldsOf(form)
  const given = z.object({ code: typed(SAYS.setupCodeMissing) }).safeParse(fields)
  if (!given.success) return { faults: faultsOf(given.error) }
  const result = await checkSetupCode(given.data.code)
  if (result.ok) return goOn(result.access, fields.next)
  beginAgain(result.reason, fields.next)
  const code = aboutCode(result.reason)
  return code ? { faults: { code } } : { problem: SAYS.down }
}

export async function giveAppCode(_: CodeState, form: FormData): Promise<CodeState> {
  const fields = fieldsOf(form)
  const given = z.object({ code: appCode }).safeParse(fields)
  if (!given.success) return { faults: faultsOf(given.error) }
  const result = await verifyAppCode({ code: given.data.code, purpose: 'sign_in' })
  if (result.ok) return goOn(result.access, fields.next)
  beginAgain(result.reason, fields.next)
  const code = aboutCode(result.reason)
  return code ? { faults: { code } } : { problem: SAYS.down }
}

/** The set-up: a name leads to the picture, and a code from the new app adds it. */
export async function addSetupApp(state: AddAppState, form: FormData): Promise<AddAppState> {
  const fields = fieldsOf(form)
  // An old tab, after the set-up was finished in another one.
  if ((await readAccess()).access === 'admin') return goOn('admin', fields.next)
  const begun = newApp.safeParse(state.app)
  if (fields.step !== 'confirm' || !begun.success) {
    const name = textOf(fields.name)
    const given = z.object({ name: appName }).safeParse(fields)
    if (!given.success) return { name, faults: faultsOf(given.error) }
    const result = await startApp(given.data.name)
    if (!result.ok) {
      beginAgain(result.reason, fields.next)
      return { name, problem: SAYS.down }
    }
    return { name, app: { name: given.data.name, qrCode: smallQrCode(result.qrCode), secret: result.secret } }
  }

  const app = begun.data
  const twoDevices = fields.twoDevices !== undefined
  const kept = { app, twoDevices }
  const given = z.object({ code: appCode }).safeParse(fields)
  // Asked at the service, and before the code is used up.
  const count = await addedApps()
  if (count === null) return { ...kept, problem: SAYS.down }
  const faults = {
    ...(given.success ? {} : faultsOf(given.error)),
    ...(count > 0 && !twoDevices ? { twoDevices: SAYS.twoDevicesMissing } : {}),
  }
  if (!given.success || Object.keys(faults).length > 0) return { ...kept, faults }

  const result = await confirmApp(given.data.code)
  if (result.ok) return goOn(result.access, fields.next)
  beginAgain(result.reason, fields.next)
  if (result.reason === 'start_again') return { name: app.name, faults: { name: SAYS.startAgain } }
  const code = aboutCode(result.reason)
  return code ? { ...kept, faults: { code } } : { ...kept, problem: SAYS.down }
}

// The customers, for staff --------------------------------------------------------------------------------

const CUSTOMERS = '/admin/customers'

export async function sendResetEmail(_: SendResetState, form: FormData): Promise<SendResetState> {
  await requireAdmin()
  const result = await sendReset({ userId: textOf(form.get('user')) })
  if (result.ok) return { sent: result.email }
  // Here it means that the customer is gone, not that the person may not be here.
  if (result.reason === 'not_allowed') return { problem: SAYS.noCustomer }
  beginAgain(result.reason, CUSTOMERS)
  return { problem: result.reason === 'used_up' ? SAYS.staffUsedUp : SAYS.tryLater }
}

/** Sends a link to the new address. Nothing changes before its press. */
export async function changeCustomerEmail(_: ChangeEmailState, form: FormData): Promise<ChangeEmailState> {
  await requireAdmin()
  const typed = textOf(form.get('email'))
  const given = z.object({ email }).safeParse({ email: typed })
  if (!given.success) return { email: typed, faults: faultsOf(given.error) }
  const result = await changeAddress({ userId: textOf(form.get('user')), newEmail: given.data.email })
  if (result.ok) return { sent: given.data.email }
  const fault = (
    { taken: SAYS.takenAddress, same: SAYS.sameAddress, no_address: SAYS.emailMissing } as Partial<
      Record<Reason, string>
    >
  )[result.reason]
  if (fault) return { email: typed, faults: { email: fault } }
  if (result.reason === 'not_allowed') return { email: typed, problem: SAYS.noCustomer }
  beginAgain(result.reason, CUSTOMERS)
  return { email: typed, problem: SAYS.tryLater }
}

// The Team page -------------------------------------------------------------------------------------

/** The fresh code that every change to an admin uses up. Null when it is right. */
async function freshCode(
  code: string,
): Promise<(Pick<AdminState, 'problem'> & { faults?: { appCode: string } }) | null> {
  const result = await verifyAppCode({ code, purpose: 'change' })
  if (result.ok) return null
  beginAgain(result.reason, TEAM)
  const fault = aboutCode(result.reason)
  return fault ? { faults: { appCode: fault } } : { problem: SAYS.changeFailed }
}

/** What an error of the three functions in the database means. */
function refusedChange(code: string): AdminState {
  if (code === '42501') return { faults: { appCode: SAYS.freshCode } }
  if (code === '55000') return { problem: SAYS.lastAdmin }
  return { problem: code === 'P0002' ? SAYS.noAdminAnyMore : SAYS.changeFailed }
}

/** What grant_admin() says about the address. All of it comes as P0001, told apart by the message alone. */
const ABOUT_ADDRESS = new Map([
  ['no auth user with that email', SAYS.noAccount],
  ['that email address is not confirmed', SAYS.noAccount],
  ['more than one auth user with that email', SAYS.manyAccounts],
])

export async function addAdmin(_: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin()
  const fields = fieldsOf(form)
  const kept = { email: textOf(fields.email) }
  const given = z.object({ email, appCode }).safeParse(fields)
  if (!given.success) return { ...kept, faults: faultsOf(given.error) }
  const address = normalEmail(given.data.email)

  // Before the code, which works only once: a wrong address is no reason to wait for the next one.
  const supabase = await createServerSupabase()
  const account = await supabase.from('customers').select('id').eq('email', address).maybeSingle()
  if (account.error) return { ...kept, problem: SAYS.changeFailed }
  if (!account.data) return { ...kept, faults: { email: SAYS.noAccount } }
  const { id } = account.data
  const known = await supabase.from('admin_users').select('setup_done_at').eq('user_id', id).maybeSingle()
  if (known.data?.setup_done_at) return { ...kept, faults: { email: SAYS.isAdmin } }

  const refused = await freshCode(given.data.appCode)
  if (refused) return { ...kept, ...refused }
  const { data, error } = await supabase.rpc('grant_admin', { user_email: address })
  refresh()
  if (error) {
    const fault = error.code === 'P0001' && ABOUT_ADDRESS.get(error.message)
    return { ...kept, ...(fault ? { faults: { email: fault } } : refusedChange(error.code)) }
  }
  const setupCode = data[0]?.setup_code
  // Somebody else was faster, and they have finished already.
  if (!setupCode) return { ...kept, faults: { email: SAYS.isAdmin } }
  return { done: { what: 'added', id, email: address, setupCode } }
}

/** Removes an admin, or resets the code apps of one who lost both. */
export async function changeAdmin(_: AdminState, form: FormData): Promise<AdminState> {
  const me = await requireAdmin()
  const fields = fieldsOf(form)
  const target = z.object({ what: z.enum(['remove', 'reset']), user: z.uuid() }).safeParse(fields)
  if (!target.success) return { problem: SAYS.changeFailed }
  const given = z.object({ appCode }).safeParse(fields)
  if (!given.success) return { faults: faultsOf(given.error) }
  const { what, user } = target.data

  const supabase = await createServerSupabase()
  const account = await supabase.from('customers').select('email').eq('id', user).maybeSingle()
  const refused = await freshCode(given.data.appCode)
  if (refused) return refused

  const person = { id: user, email: account.data?.email ?? '' }
  if (what === 'remove') {
    const { error } = await supabase.rpc('revoke_admin', { p_user: user })
    if (!error && user === me.id) {
      // The database has ended the session; the browser forgets it here.
      await signOut('this')
      redirect('/login')
    }
    refresh()
    return error ? refusedChange(error.code) : { done: { what: 'removed', ...person } }
  }
  const { data: setupCode, error } = await supabase.rpc('reset_admin_apps', { p_user: user })
  refresh()
  return error || !setupCode
    ? refusedChange(error?.code ?? '')
    : { done: { what: 'reset', ...person, setupCode } }
}

/** One more app for an admin at work: a code from an app they have, then one from the new app. */
export async function addOwnApp(state: AddAppState, form: FormData): Promise<AddAppState> {
  await requireAdmin()
  const fields = fieldsOf(form)
  const begun = newApp.safeParse(state.app)
  if (fields.step !== 'confirm' || !begun.success) {
    const name = textOf(fields.name)
    const given = z.object({ appCode, name: appName }).safeParse(fields)
    if (!given.success) return { name, faults: faultsOf(given.error) }
    const refused = await freshCode(given.data.appCode)
    if (refused) return { name, ...refused }
    const result = await startApp(given.data.name)
    if (!result.ok) {
      beginAgain(result.reason, TEAM)
      return { name, problem: SAYS.changeFailed }
    }
    return { name, app: { name: given.data.name, qrCode: smallQrCode(result.qrCode), secret: result.secret } }
  }

  const app = begun.data
  const given = z.object({ code: appCode }).safeParse(fields)
  if (!given.success) return { app, faults: faultsOf(given.error) }
  const result = await confirmApp(given.data.code)
  refresh()
  if (result.ok) return { added: app.name }
  beginAgain(result.reason, TEAM)
  if (result.reason === 'fresh_code_needed' || result.reason === 'start_again')
    return { name: app.name, faults: { appCode: SAYS.tooSlow } }
  const code = aboutCode(result.reason)
  return code ? { app, faults: { code } } : { app, problem: SAYS.changeFailed }
}

export async function removeOwnApp(_: RemoveAppState, form: FormData): Promise<RemoveAppState> {
  await requireAdmin()
  const fields = fieldsOf(form)
  const given = z.object({ appCode }).safeParse(fields)
  if (!given.success) return { faults: faultsOf(given.error) }
  const result = await removeApp({ factorId: textOf(fields.app), appCode: given.data.appCode })
  if (result.ok && result.signedOut) redirect(signInPage('/login', TEAM))
  refresh()
  if (result.ok) return { removed: true }
  // Here it means that the app is gone, not that the person may not be here.
  if (result.reason === 'not_allowed') return { problem: SAYS.appGone }
  if (result.reason === 'last_app') return { problem: SAYS.oneApp }
  beginAgain(result.reason, TEAM)
  const fault = aboutCode(result.reason)
  return fault ? { faults: { appCode: fault } } : { problem: SAYS.changeFailed }
}
