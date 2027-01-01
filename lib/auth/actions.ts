'use server'

import { refresh } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { readAccess, requireAdmin } from '@/lib/auth/access'
import { addedApps } from '@/lib/auth/added-apps'
import {
  confirmApp,
  giveSetupCode as checkSetupCode,
  removeApp,
  startApp,
  verifyAppCode,
} from '@/lib/auth/admin-apps'
import { askedAddress, forgetAddress, keepAddress } from '@/lib/auth/asked-address'
import { BY_LINK_COOKIE, BY_LINK_SECONDS } from '@/lib/auth/by-link'
import { openedLink } from '@/lib/auth/email-link'
import {
  type AddAppState,
  type AdminState,
  type CodeState,
  type EmailCodeState,
  type FormState,
  type LinkState,
  type NewApp,
  type PasswordState,
  type RemoveAppState,
  SAYS,
  type SendAgainState,
  type SignInState,
} from '@/lib/auth/form-state'
import { normalEmail } from '@/lib/auth/normal-email'
import { smallQrCode } from '@/lib/auth/qr-picture'
import {
  requestCode,
  sendNewLink,
  signInWithCode,
  signInWithLink,
  signInWithPassword,
  signOut,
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
const signInPage = (step: '/login' | '/login/admin', next: unknown) =>
  signInAddress(step, typeof next === 'string' ? next : null, SITE)
/** The page to return to, before it is kept or sent. Null when there is none, or it is not for that. */
function nextIn({ next }: Record<string, unknown>): string | null {
  const path = returnPath(next, SITE)
  // What is refused becomes the account page.
  return path === '/customer' && next !== path ? null : path
}
const goOn = (access: SignedIn, next: unknown): never => redirect(pageAfter(access, next, SITE))

/** When the session does not fit the form any more, its page knows the right step. */
function beginAgain(reason: Reason, next: unknown) {
  if (reason === 'signed_out') redirect(signInPage('/login', next))
  if (reason === 'password_first' || reason === 'not_allowed') redirect(signInPage('/login/admin', next))
}

/** The sentence beside the field of a code, or undefined when it is not about the code. */
const aboutCode = (reason: Reason) =>
  (
    ({ wrong: SAYS.wrongCode, used: SAYS.usedCode, paused: SAYS.pausedCode }) as Partial<
      Record<Reason, string>
    >
  )[reason]

// Signing in ----------------------------------------------------------------------------------------

/** Whether the visitor passed the check against robots. No form shows it yet, so the stricter limits count (T039). */
const checkedForRobots = false

/**
 * Nothing tells a first visit from a browser that blocks cookies, until one was sent and did or did not come back. So
 * after the step that sends the first ones, /auth/cookies looks and leads on.
 */
const sendsNoCookies = async () => (await cookies()).getAll().length === 0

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

/** The form of `/login`, with a button for each way in: the password, or an email with a code (`way=email`). */
export async function signIn(_: SignInState, form: FormData): Promise<SignInState> {
  const fields = fieldsOf(form)
  const kept = { email: textOf(fields.email), stay: fields.stay !== undefined }
  const isFirst = await sendsNoCookies()

  if (fields.way === 'email') {
    const given = z.object({ email }).safeParse(fields)
    if (!given.success) return { ...kept, faults: faultsOf(given.error) }
    const next = nextIn(fields)
    const asked = await requestCode('sign_in', { ...given.data, next, checkedForRobots })
    if (!asked.ok) return { ...kept, ...aboutEmail(asked.reason) }
    await keepAddress('sign_in', { ...given.data, next, stay: kept.stay })
    redirect(isFirst ? '/auth/cookies?step=code' : '/login/code')
  }

  const given = z.object({ email, password }).safeParse(fields)
  if (!given.success) return { ...kept, faults: faultsOf(given.error) }
  const result = await signInWithPassword({ ...given.data, stay: kept.stay, checkedForRobots })
  if (!result.ok) return { ...kept, ...aboutPassword(result.reason) }
  if (isFirst) {
    redirect(`/auth/cookies?${new URLSearchParams({ next: textOf(fields.next) })}`)
  }
  return goOn(result.access, fields.next)
}

/** The code from the email, for the address that this browser asked with. */
export async function giveEmailCode(_: EmailCodeState, form: FormData): Promise<EmailCodeState> {
  const fields = fieldsOf(form)
  const stay = fields.stay !== undefined
  const asked = await askedAddress('sign_in')
  if (!asked) redirect('/login')
  const given = z.object({ code: typed(SAYS.emailCodeMissing) }).safeParse(fields)
  if (!given.success) return { stay, faults: faultsOf(given.error) }
  const result = await signInWithCode({ email: asked.email, code: given.data.code, stay })
  if (result.ok) {
    await forgetAddress()
    return goOn(result.access, asked.next)
  }
  const code = aboutCode(result.reason)
  return { stay, ...(code ? { faults: { code } } : { problem: SAYS.down }) }
}

export async function sendCodeAgain(): Promise<SendAgainState> {
  const asked = await askedAddress('sign_in')
  if (!asked) redirect('/login')
  const { email: address, next, stay } = asked
  const result = await requestCode('sign_in', { email: address, next, checkedForRobots })
  if (!result.ok) return aboutEmail(result.reason)
  await keepAddress('sign_in', { email: address, next, stay })
  return { sent: true }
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
    ;(await cookies()).set(BY_LINK_COOKIE, '1', privateCookie(BY_LINK_SECONDS))
    if (opened?.kind === 'reset') redirect(signInAddress('/reset-password', opened.next, SITE))
    return goOn(result.access, opened?.next)
  }
  if (result.reason === 'old_link') return { stay, old: true }
  if (result.reason === 'other_link') return { stay, problem: SAYS.otherLink }
  return { stay, problem: aboutCode(result.reason) ?? SAYS.down }
}

/** Another email like the one whose link is old. */
export async function sendLinkAgain(_: FormState, form: FormData): Promise<FormState> {
  const link = textOf(fieldsOf(form).link)
  const result = await sendNewLink({ checkedForRobots, link })
  if (!result.ok) {
    if (result.reason === 'start_again') redirect('/login')
    if (result.reason === 'other_link') return { problem: SAYS.otherLink }
    return aboutEmail(result.reason)
  }
  const { kind, email: address, next } = result
  const isReset = kind === 'reset'
  // To finish a registration, its code is enough: nothing was typed yet that could be lost.
  await keepAddress(isReset ? 'reset' : 'sign_in', { email: address, next, stay: false })
  redirect(isReset ? '/reset-password' : '/login/code')
}

/** For an admin who is signed in without a password, or whose time is over. */
export async function giveAdminPassword(_: PasswordState, form: FormData): Promise<PasswordState> {
  const fields = fieldsOf(form)
  const given = z.object({ password }).safeParse(fields)
  if (!given.success) return { faults: faultsOf(given.error) }
  const { access, person } = await readAccess()
  if (access === 'down') return { problem: SAYS.down }
  if (!person) redirect(signInPage('/login', fields.next))
  const result = await signInWithPassword({
    email: person.email,
    ...given.data,
    stay: false,
    checkedForRobots,
  })
  return result.ok ? goOn(result.access, fields.next) : aboutPassword(result.reason)
}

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
