import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { sql } from './support/database.ts'
import { asServer, asStranger, deleteLater, makePerson, newEmail, signIn } from './support/people.ts'
import { type Microsoft, nextAtMicrosoft, throughMicrosoft } from './support/provider.ts'
import { localStack, SITE_URL } from './support/stack.ts'
import { expect, test } from './support/test.ts'

// 006 US4 scenario 3, US3 scenario 8: a Microsoft account can carry an address that nobody proved. Who calls the
// service past our site must not get into the account of the person who has that address. The rule is a trigger
// on auth.identities; its cases are in supabase/tests/database/110_provider_identities.test.sql.

type Way = { provider?: string; flowType?: 'pkce' | 'implicit' }

/** With the public key only, as anybody can. */
async function comeFromMicrosoft(person: Microsoft, { provider = 'azure', flowType = 'pkce' }: Way = {}) {
  await nextAtMicrosoft(person)
  const { API_URL, PUBLISHABLE_KEY } = localStack()
  const { auth } = createClient(API_URL, PUBLISHABLE_KEY, {
    auth: { flowType, persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const landed = await throughMicrosoft(
    await auth.signInWithOAuth({
      provider: provider as 'azure',
      options: { redirectTo: `${SITE_URL}/auth/callback`, skipBrowserRedirect: true },
    }),
  )
  const code = landed.searchParams.get('code')
  const inHash = new URLSearchParams(landed.hash.slice(1))
  let userId = null
  if (code) {
    const { data, error } = await auth.exchangeCodeForSession(code)
    if (error) throw error
    userId = data.user.id
  } else if (inHash.has('access_token')) {
    userId = (await auth.getUser(inHash.get('access_token') ?? '')).data.user?.id ?? null
  }
  if (userId) deleteLater(userId)
  return { userId, answer: landed.searchParams.get('error_description') }
}

/** Every account that this address leads to: its ways in and its sessions. */
const accounts = (email: string) =>
  sql(`select u.id, (select string_agg(i.provider, ',' order by i.provider) from auth.identities i where i.user_id = u.id),
      (select count(*) from auth.sessions s where s.user_id = u.id)
    from auth.users u
    where u.email = '${email}' or u.raw_user_meta_data ->> 'email' = '${email}'
      or exists (select 1 from auth.identities i where i.user_id = u.id and i.email = '${email}')`)

const UNPROVEN: [string, Omit<Extract<Microsoft, { email: unknown }>, 'email'>][] = [
  ['says nothing about it', {}],
  ['says no', { edov: false }],
  ['says "0"', { edov: '0' }],
]
const WAYS: [string, Way][] = [
  ['with a code', {}],
  ['with a session at once', { flowType: 'implicit' }],
  ['under another spelling', { provider: 'AZURE' }],
]

for (const [says, proof] of UNPROVEN) {
  for (const [how, way] of WAYS) {
    test(`an address of somebody else, when Microsoft ${says}, opens nothing ${how}`, async () => {
      const victim = await makePerson()
      const before = await accounts(victim.email)
      expect(before).toEqual([`${victim.id}|email|0`])

      const came = await comeFromMicrosoft({ email: victim.email, subject: randomUUID(), ...proof }, way)
      expect(came).toEqual({ userId: null, answer: 'Error creating identity' })
      expect(await accounts(victim.email)).toEqual(before)
      expect((await signIn(victim)).session.user.id).toBe(victim.id)
    })
  }

  test(`a new address, when Microsoft ${says}, leaves nothing behind`, async () => {
    const email = newEmail()
    expect((await comeFromMicrosoft({ email, ...proof })).userId).toBeNull()
    expect(await accounts(email)).toEqual([])
    expect(await sql(`select id from public.customers where email = '${email}'`)).toEqual([])
  })
}

for (const edov of [true, '1', 'true']) {
  test(`a proven address (${JSON.stringify(edov)}) makes an account and finds an existing one`, async () => {
    const email = newEmail()
    const { userId } = await comeFromMicrosoft({ email, edov })
    expect(await accounts(email)).toEqual([`${userId}|azure|1`])
    expect(await sql(`select id from public.customers where email = '${email}'`)).toEqual([userId])

    const person = await makePerson()
    expect((await comeFromMicrosoft({ email: person.email, edov })).userId).toBe(person.id)
    expect(await accounts(person.email)).toEqual([`${person.id}|azure,email|1`])
    expect((await signIn(person)).session.user.id).toBe(person.id)
  })
}

test('a Microsoft account that is known cannot take the address of somebody else later', async () => {
  const [victim, email, subject] = [await makePerson(), newEmail(), randomUUID()]
  const { userId } = await comeFromMicrosoft({ email, subject, edov: true })

  // Otherwise the next provider that proves the address would lead its owner into this account.
  expect(await comeFromMicrosoft({ email: victim.email, subject })).toEqual({
    userId: null,
    answer: 'the provider did not confirm this address',
  })
  expect(await accounts(victim.email)).toEqual([`${victim.id}|email|0`])
  expect((await comeFromMicrosoft({ email, subject, edov: true })).userId).toBe(userId)
})

test('a Microsoft account without an address is refused, new or known', async () => {
  const [email, subject] = [newEmail(), randomUUID()]
  const refused = { userId: null, answer: 'Error getting user email from external provider' }
  expect(await comeFromMicrosoft({ email: null, subject })).toEqual(refused)
  await comeFromMicrosoft({ email, subject, edov: true })
  const before = await accounts(email)
  expect(await comeFromMicrosoft({ email: null, subject })).toEqual(refused)
  expect(await accounts(email)).toEqual(before)
})

test('a person with a Microsoft account can be deleted softly, and it opens a new account afterwards', async () => {
  const [email, subject] = [newEmail(), randomUUID()]
  const first = (await comeFromMicrosoft({ email, subject, edov: true })).userId ?? ''
  expect((await asServer().auth.admin.deleteUser(first, true)).error).toBeNull()
  const emptied = () =>
    sql(`select identity_data, provider_id <> '${subject}' from auth.identities where user_id = '${first}'`)
  expect(await emptied()).toEqual(['{}|t'])

  const { userId } = await comeFromMicrosoft({ email, subject, edov: true })
  expect(userId).not.toBe(first)
  expect(await accounts(email)).toEqual([`${userId}|azure|1`])
  expect(await emptied()).toEqual(['{}|t'])
})

// Signing in with Apple waits until after launch. Switched on at the service, every token of Apple would do.
test('the service itself takes nobody from Apple', async () => {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const token = `${part({ alg: 'RS256' })}.${part({ iss: 'https://appleid.apple.com', sub: '1' })}.x`
  const { error } = await asStranger().auth.signInWithIdToken({ provider: 'apple', token })
  expect(error?.code).toBe('provider_disabled')
  const started = await fetch(new URL('/auth/v1/authorize?provider=apple', localStack().API_URL), {
    redirect: 'manual',
  })
  expect(started.status).toBe(400)
})
