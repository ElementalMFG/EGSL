// What the forms of signing in and of the Team page show after they were sent. Shared by the actions on the
// server and the forms in the browser, so nothing secret belongs here.

/** The sentences. Those of specs/006-auth-and-access/contracts/pages.md are fixed there. */
export const SAYS = {
  wrongPassword: 'Email or password is not right.',
  pausedPassword: 'Too many tries. Wait 15 minutes, or sign in with an email.',
  pausedVisitor: 'Too many tries from this connection. Sign in with an email, or try again in an hour.',
  pausedCode: 'Too many tries. Wait 15 minutes, then try again.',
  endedCode: 'Too many wrong tries. This set-up code no longer works. Ask for a new one.',
  usedCode: 'This code was used already. Please wait for the next one.',
  wrongCode: 'That code is not right or too old.',
  down: 'Signing in does not work just now. Please try again in a few minutes.',
  usedUp: 'We cannot send email just now. Please use another way to sign in.',
  otherLink: 'Another link was opened in this browser. Open the link from your email again.',
  oldLink: 'This link no longer works.',
  noCookies: 'Your browser blocks cookies, which signing in needs.',
  cancelled: 'Signing in was cancelled.',
  tookTooLong: 'That took too long. Please try again.',
  unconfirmed: 'This account has no confirmed email address. Sign in with a link by email instead.',

  emailMissing: 'Please enter an email address, like name@example.com.',
  passwordMissing: 'Please enter your password.',
  appCodeMissing: 'Please enter the six digits from your code app.',
  emailCodeMissing: 'Please enter the eight digits from the email.',
  setupCodeMissing: 'Please enter the set-up code.',
  nameMissing: 'Please give the device a name.',
  nameLong: 'Please use a shorter name, with at most 40 characters.',
  twoDevicesMissing: 'Please confirm that the two apps are on different devices.',
  startAgain: 'That took too long. Please press "Show QR code" and scan the new picture.',

  noAccount: 'There is no confirmed account with this address.',
  manyAccounts: 'More than one account has this address, so nobody was added.',
  isAdmin: 'This person is an admin already.',
  freshCode: 'Please enter a new code from your app.',
  tooSlow: 'That took longer than two minutes. Please start again with a new code.',
  oneApp: 'You have one code app left. Add a second one on another device.',
  lastAdmin: 'The last admin cannot be removed.',
  noAdminAnyMore: 'This person is not an admin any more.',
  appGone: 'This code app is not in your list any more.',
  newPasswordMissing: 'Please enter a new password.',
  ownNameMissing: 'Please enter your name.',
  ownNameLong: 'Please use at most 120 characters.',
  phoneWrong: 'Please enter a whole phone number, or leave this empty.',
  companyLong: 'Please use at most 120 characters.',
  hadAccount:
    'You already had an account, so you are signed in to it. A name and password typed while registering were not used.',
  samePassword: 'This is your password already. Please choose another one.',
  wrongCurrent: 'Your current password is not right.',
  codeTooOld: 'The code from the email was given too long ago. Please ask for a new email.',
  otherPerson: 'Somebody else has signed in in this browser. Please ask for a new email.',
  tryLater: 'That did not work just now. Please try again in a few minutes.',

  takenAddress: 'Another account has this address.',
  sameAddress: 'This is the address of the account already.',
  staffUsedUp: 'We cannot send email just now. Please try again tomorrow.',
  noCustomer: 'This customer is not in the list any more.',
  changeFailed: 'That did not work just now. Look at the list, then try again in a few minutes.',
}

/** The ways in with another account, by their names in AUTH_PROVIDERS. */
export const PROVIDER_NAMES: Record<'google' | 'azure', string> = { google: 'Google', azure: 'Microsoft' }

/** Why nobody is signed in after Google or Microsoft: /auth/callback puts one of these names into `/login?reason=`. */
const PROVIDER_REASONS = new Map<unknown, string>([
  ['cancelled', SAYS.cancelled],
  ['unconfirmed', SAYS.unconfirmed],
  ['start_again', SAYS.tookTooLong],
  ['paused', SAYS.pausedPassword],
  ['down', SAYS.down],
])
/** The sentence for it. Anybody can write an address, so everything else has none. */
export const providerSaid = (reason: unknown): string | undefined => PROVIDER_REASONS.get(reason)

/** The screen after asking for an email, the same for every address. */
export const emailAsked = (address: string): string =>
  `An email is on its way to ${address}. It has a code and a link, valid for one hour. If no new email comes, use the newest one you have.`

/** For staff. Above a limit nothing goes out, and nobody is told, so it must be true then too. */
export const staffSent = (address: string): string =>
  `An email is on its way to ${address}. If no new one comes, they can use the newest one they have, or ask for one later.`

export type FormState<Field extends string = string> = {
  /** A sentence for each field that is not right. */
  faults?: Partial<Record<Field, string>>
  /** What belongs to no field. */
  problem?: string
}

/** Forms that a stranger can send. `robotCheck`: show the check against robots from now on. */
type Checked = { robotCheck?: boolean }

export type SignInState = FormState<'email' | 'password'> & Checked & { email?: string; stay?: boolean }
export type AskEmailState = FormState<'email'> & Checked & { email?: string }
export type RegisterState = FormState<'code' | 'name' | 'password' | 'phone' | 'company'> & {
  name?: string
  phone?: string
  company?: string
  news?: boolean
}
export type NewPasswordState = FormState<'current' | 'password' | 'appCode'> & { done?: boolean }
export type NameState = FormState<'name'> & { name?: string; saved?: boolean }
export type DoneState = FormState & { done?: boolean }
/** `old`: the link is damaged or too old. */
export type SignOutLinkState = DoneState & { old?: boolean }
/** `done`: the address that the account has now. */
export type NewAddressState = FormState & { done?: string; old?: boolean }
/** `sent`: the address that the email went to. */
export type SendResetState = FormState & { sent?: string }
export type ChangeEmailState = FormState<'email'> & { email?: string; sent?: string }
export type EmailCodeState = FormState<'code'> & { stay?: boolean }
export type SendAgainState = FormState & Checked & { sent?: boolean }
export type LinkState = FormState & { stay?: boolean; /** Used, damaged or too old. */ old?: boolean }
export type PasswordState = FormState<'password'> & Checked
export type CodeState = FormState<'code'>

/** An app that was begun: its picture and its key are shown this once. */
export type NewApp = { name: string; qrCode: string; secret: string }
export type AddAppState = FormState<'appCode' | 'name' | 'code' | 'twoDevices'> & {
  name?: string
  twoDevices?: boolean
  app?: NewApp
  /** The name of the app that was just added. */
  added?: string
}
export type RemoveAppState = FormState<'appCode'> & { removed?: boolean }

/** `setupCode` is shown this once, and kept nowhere. */
export type AdminChange = { id: string; email: string } & (
  { what: 'added' | 'reset'; setupCode: string } | { what: 'removed' }
)
export type AdminState = FormState<'email' | 'appCode'> & { email?: string; done?: AdminChange }
