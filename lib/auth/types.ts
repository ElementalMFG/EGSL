import { z } from 'zod'

/** What my_access() in the database says: how far this session has come. */
export const accessSchema = z.enum([
  'none',
  'customer',
  'admin_password',
  'admin_setup_code',
  'admin_apps',
  'admin_code',
  'admin',
])
export type Access = z.infer<typeof accessSchema>

/** Where somebody stands who is signed in. */
export type SignedIn = Exclude<Access, 'none'>

/** Why something did not work. The pages turn these into the sentences of contracts/pages.md. */
export type Reason =
  | 'wrong' // password or code
  | 'paused' // too many tries
  | 'paused_visitor' // too many wrong passwords of this visitor, whatever the addresses; up to an hour
  | 'wrong_app_code' // where a password can be wrong too
  | 'used' // an app code that was right, but works only once
  | 'code_ended' // too many wrong tries: this set-up code never works again
  | 'used_up' // no email can go out today
  | 'old_link'
  | 'other_link' // the browser opened another link after the page was shown
  | 'down' // the service or the database does not answer
  | 'signed_out'
  | 'not_allowed' // this person has nothing to do here
  | 'password_first' // an admin session that has to begin again
  | 'start_again' // the step before is missing or too old
  | 'fresh_code_needed' // a change to an admin needs an app code just before
  | 'app_code_needed' // an admin's new password needs `appCode`
  | 'current_needed' // a new password needs `current`
  | 'code_needed' // a first password needs a code by email just before
  | 'last_app' // an admin keeps at least one
  | 'short'
  | 'long'
  | 'common'
  | 'address'
  | 'same' // the new password or address is the old one
  | 'no_address' // not an email address
  | 'taken' // another account has the address; only for staff and the mailbox itself
  | 'cancelled'
  | 'unconfirmed' // the provider does not vouch for the address
  | 'not_offered'

export type Result<Value extends object = object, Why extends Reason = Reason> =
  ({ ok: true } & Value) | { ok: false; reason: Why }
