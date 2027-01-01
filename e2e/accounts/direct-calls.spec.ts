import type { AuthError } from '@supabase/supabase-js'
import { sql } from './support/database.ts'
import { mailCount } from './support/mail.ts'
import {
  asServer,
  asStranger,
  deleteLater,
  linkSession,
  makePerson,
  newEmail,
  type Person,
} from './support/people.ts'
import { expect, test } from './support/test.ts'

// 006 T024: the trial of research R1, kept as a test (FR-029). Who calls the sign-in service past our site has
// only the public key. Right passwords and real addresses must not help there. What our own forms do on the
// same service is in admin.spec.ts.

type Call = (
  client: ReturnType<typeof asStranger>,
  given: { confirmed: Person; waiting: Person; unknown: string },
) => Promise<{ error: AuthError | null }>

/** Every call that opens a session, makes an account or sends an email. */
const CALLS: Record<string, Call> = {
  'sign in with the right password': ({ auth }, { confirmed: { email, password } }) =>
    auth.signInWithPassword({ email, password }),
  register: ({ auth }, { unknown: email, confirmed: { password } }) => auth.signUp({ email, password }),
  'reset a password': ({ auth }, { confirmed: { email } }) => auth.resetPasswordForEmail(email),
  'ask for a code or link': ({ auth }, { confirmed: { email } }) =>
    auth.signInWithOtp({ email, options: { shouldCreateUser: false } }),
  'register by a code or link': ({ auth }, { unknown: email }) => auth.signInWithOtp({ email }),
  'ask for the confirmation again': ({ auth }, { waiting: { email } }) =>
    auth.resend({ type: 'signup', email }),
}

/** Makes one call with real people of its own, and says what became of it. */
async function outcome(client: ReturnType<typeof asStranger>, call: Call) {
  const unknown = newEmail()
  const [confirmed, waiting] = await Promise.all([makePerson(), makePerson({ confirmed: false })])
  const { error } = await call(client, { confirmed, waiting, unknown })
  const session = (await client.auth.getSession()).data.session !== null
  const accounts = await sql(`select id from auth.users where email = '${unknown}'`)
  accounts.forEach(deleteLater)
  const emails = await Promise.all([confirmed.email, waiting.email, unknown].map((to) => mailCount(to)))
  return {
    answer: error?.code ?? 'ok',
    session,
    account: accounts.length > 0,
    emails: emails.reduce((sum, count) => sum + count),
  }
}

for (const [name, call] of Object.entries(CALLS)) {
  test(`nobody can ${name} past our site, and our server can`, async () => {
    const refused = { answer: 'captcha_failed', session: false, account: false, emails: 0 }
    const direct = await Promise.all([1, 2, 3, 4].map(() => outcome(asStranger(), call)))
    expect(direct).toEqual([refused, refused, refused, refused])

    // The control: the very same call is right in itself, and only the key of our server makes the difference.
    const ours = await outcome(asServer(), call)
    expect(ours.answer).toBe('ok')
    // The service itself never sends an email, whoever asks (research R2).
    expect(ours.emails).toBe(0)
    expect(ours.session).toBe(name === 'sign in with the right password')
    expect(ours.account).toBe(name.startsWith('register'))
  })
}

test('a link that our server makes signs its person in', async () => {
  const person = await makePerson()
  expect((await linkSession(person)).user.id).toBe(person.id)
})
