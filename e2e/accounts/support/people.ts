import { randomUUID } from 'node:crypto'
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../../types/database.ts'
import { type App, codeApp } from './apps.ts'
import { idList, sql } from './database.ts'
import { localStack, TEST_NETWORK } from './stack.ts'
import { totp } from './totp.ts'

export type Person = { id: string; email: string; password: string }

const given = new Set<string>()
/**
 * An address nobody else in the run has: the limits of sign-in count per address. Whoever gets an account with it,
 * also by our pages, is deleted after the test.
 */
export const newEmail = () => {
  const email = `person-${randomUUID()}@example.test`
  given.add(email)
  return email
}

const idsOfGiven = () =>
  `select id from auth.users where email in (${Array.from(given, (email) => `'${email}'`).join(', ')})`

/**
 * Takes the emails of the running test off the count of the day, which the whole site shares: strangers may ask for
 * 85, and the flows ask for more. Visitors of the flows are recognised by their network (support/test.ts).
 */
export async function forgetEmails(): Promise<void> {
  await sql(`delete from public.sign_in_events where kind = 'email_request' and ip << '${TEST_NETWORK}'`)
  if (given.size > 0) await sql(`delete from public.email_log where user_id in (${idsOfGiven()})`)
}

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
/**
 * Deletes everybody the running test made. support/test.ts calls it after each test.
 *
 * The database refuses to lose its last finished admin, also when the account goes, and that rule stays as it is.
 * So their code apps are reset first, as in the written way back: that is allowed for the last one too, and
 * afterwards they are no finished admin any more. Nobody is told: their jobs go as well, and the emails they got
 * do not count towards the allowance of the day.
 */
export async function deletePeople(): Promise<void> {
  await forgetEmails()
  if (given.size > 0) for (const id of await sql(idsOfGiven())) made.add(id)
  given.clear()
  if (made.size === 0) return
  const server = asServer()
  for (const id of made) {
    const { error } = await server.rpc('reset_admin_apps', { p_user: id })
    // P0002: no admin.
    if (error && error.code !== 'P0002') throw error
  }
  const ids = idList(made)
  await sql(`delete from public.jobs
      where payload ->> 'user_id' in (${ids}) or payload ->> 'about_user_id' in (${ids})`)
  await sql(`delete from public.email_log where user_id in (${ids})`)
  for (const id of made) {
    const { error } = await server.auth.admin.deleteUser(id)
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
  // The welcome of a new account, or it would count among the emails that a test looks at.
  await sql(`delete from public.jobs where key = 'welcome:${data.user.id}'`)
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

/** Whether this password opens the account, asked of the service itself. */
export const opens = (email: string, password: string): Promise<boolean> =>
  signIn({ email, password }).then(
    () => true,
    (error: { code?: string }) => {
      if (error.code !== 'invalid_credentials') throw error
      return false
    },
  )
/** Words of small letters only: no kind of character is asked for. */
export const goodPassword = () => `violet harbour ${randomUUID().replace(/[\d-]/g, '')} teapot`

/** With the public key and the token of this person, as anybody can who has signed in. For the database only. */
export const withToken = (accessToken: string) =>
  createClient<Database>(localStack().API_URL, localStack().PUBLISHABLE_KEY, {
    accessToken: async () => accessToken,
  })

/** The session of somebody who pressed the link in an email. */
export async function linkSession({ email }: Pick<Person, 'email'>): Promise<Session> {
  const made = await asServer().auth.admin.generateLink({ type: 'magiclink', email })
  if (made.error) throw made.error
  const { data, error } = await asServer().auth.verifyOtp({
    token_hash: made.data.properties.hashed_token,
    type: 'email',
  })
  if (error || !data.session) throw error ?? new Error('The link opened no session')
  return data.session
}

/** Adds an app past our pages, as anybody can who holds a session. It never counts by itself. */
export async function enrollApp({ auth }: SupabaseClient<Database>): Promise<App & { id: string }> {
  const { data, error } = await auth.mfa.enroll({ factorType: 'totp', friendlyName: randomUUID() })
  if (error) throw error
  const checked = await auth.mfa.challengeAndVerify({ factorId: data.id, code: totp(data.totp.secret) })
  if (checked.error) throw checked.error
  return { id: data.id, ...codeApp(data.totp.secret) }
}

/** Puts a person on the list of admins and returns the code for the set-up. */
export async function grantAdmin({ email }: Pick<Person, 'email'>): Promise<string> {
  const { data, error } = await asServer().rpc('grant_admin', { user_email: email })
  if (error) throw error
  const code = data[0]?.setup_code
  if (!code) throw new Error('There is no set-up code')
  return code
}

export type Admin = Person & {
  /** In the order in which they were added. */
  apps: [Device, Device]
  /** An open admin session, outside every browser. */
  session: Session
  sessionId: string
}
type Device = App & { id: string; name: string }

/**
 * An admin who has finished the set-up: the code, two apps and the session, each given to the database in the
 * order in which lib/auth/admin-apps.ts does it. The codes used here do not count as used on our pages.
 */
export async function makeAdmin(): Promise<Admin> {
  const person = await makePerson()
  const code = await grantAdmin(person)
  const { client: signedIn } = await signIn(person)
  const claims = (await signedIn.auth.getClaims()).data?.claims
  const sessionId = String(claims?.session_id)
  const mine = { p_user: person.id, p_session: sessionId }
  const server = asServer()
  const done = async (step: PromiseLike<{ data: unknown; error: unknown }>, answer: unknown) => {
    const { data, error } = await step
    if (error) throw error
    if (data !== answer) throw new Error('The database refused a step of the set-up')
  }

  await done(server.rpc('accept_setup_code', { ...mine, p_code: code }), true)
  const add = async (name: string): Promise<Device> => {
    const app = await enrollApp(signedIn)
    await done(server.rpc('add_admin_app', { ...mine, p_factor: app.id, p_name: name }), null)
    return { ...app, name }
  }
  const apps: Admin['apps'] = [await add('First phone'), await add('Second phone')]
  await done(server.rpc('register_admin_session', { ...mine, p_factor: apps[1].id }), true)

  // Every admin would hear of it. A test that looks at emails means those of its own steps.
  await sql(`delete from public.jobs where payload ->> 'about_user_id' in (${idList([person.id])})`)

  const { data } = await signedIn.auth.getSession()
  if (!data.session) throw new Error('The admin has no session')
  return { ...person, apps, session: data.session, sessionId }
}

/** Lets time pass for the open admin sessions of a person: since they began, or since they were last used. */
export async function ageSessions(
  { id }: Pick<Person, 'id'>,
  column: 'started_at' | 'last_used_at',
  by: string,
) {
  const changed = await sql(`update public.admin_sessions set ${column} = now() - interval '${by}'
    where user_id in (${idList([id])}) returning 1`)
  if (changed.length === 0) throw new Error('There is no admin session')
}
