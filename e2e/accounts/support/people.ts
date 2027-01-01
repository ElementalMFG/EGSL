import { randomUUID } from 'node:crypto'
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../../types/database.ts'
import { localStack } from './stack.ts'
import { totp } from './totp.ts'

export type Person = { id: string; email: string; password: string }

/** An address nobody else in the run has: the limits of sign-in count per address. */
export const newEmail = () => `person-${randomUUID()}@example.test`

/** A client of its own each time, because a client keeps the session it signs in with. */
function client(key: string): SupabaseClient<Database> {
  return createClient<Database>(localStack().API_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
/** With the secret key, as our server: no robot check, no row-level security. */
export const asServer = () => client(localStack().SECRET_KEY)
/** With the public key, as anybody who calls the service directly. */
export const asStranger = () => client(localStack().PUBLISHABLE_KEY)

const made = new Set<string>()
/** For a person the service made itself, by signing in or registering. */
export const deleteLater = (id: string) => void made.add(id)
/** Deletes everybody the running test made. support/test.ts calls it after each test. */
export async function deletePeople(): Promise<void> {
  for (const id of made) {
    const { error } = await asServer().auth.admin.deleteUser(id)
    // A test may have deleted the person itself.
    if (error && error.code !== 'user_not_found') throw error
    made.delete(id)
  }
}

export async function makePerson({
  confirmed = true,
  password = `Pw-${randomUUID()}`,
}: { confirmed?: boolean; password?: string } = {}): Promise<Person> {
  const email = newEmail()
  const { data, error } = await asServer().auth.admin.createUser({
    email,
    password,
    email_confirm: confirmed,
  })
  if (error) throw error
  deleteLater(data.user.id)
  return { id: data.user.id, email, password }
}

/** Signs in through the service, past our pages. Returns the client that holds the session, too. */
export async function signIn({ email, password }: Pick<Person, 'email' | 'password'>): Promise<{
  session: Session
  client: SupabaseClient<Database>
}> {
  const signedIn = asServer()
  const { data, error } = await signedIn.auth.signInWithPassword({ email, password })
  if (error) throw error
  return { session: data.session, client: signedIn }
}

/** A person with admin rights and a confirmed app. `secret` is for `totp()`; the session has both factors. */
export async function makeAdmin(): Promise<Person & { secret: string; session: Session }> {
  const person = await makePerson()
  const granted = await asServer().rpc('grant_admin', { user_email: person.email })
  if (granted.error) throw granted.error

  const { client: signedIn } = await signIn(person)
  const app = await signedIn.auth.mfa.enroll({ factorType: 'totp' })
  if (app.error) throw app.error
  const { secret } = app.data.totp
  const checked = await signedIn.auth.mfa.challengeAndVerify({ factorId: app.data.id, code: totp(secret) })
  if (checked.error) throw checked.error
  const { data, error } = await signedIn.auth.getSession()
  if (error || !data.session) throw error ?? new Error('The admin has no session')
  return { ...person, secret, session: data.session }
}
