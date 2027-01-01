import type { Page } from '@playwright/test'
import { wrongCode } from './support/apps.ts'
import { lastMail, mailCount } from './support/mail.ts'
import {
  asServer,
  asStranger,
  deleteLater,
  deletePeople,
  makeAdmin,
  makePerson,
  newEmail,
  signIn,
  withToken,
} from './support/people.ts'
import { nextAtMicrosoft } from './support/provider.ts'
import { localStack, SITE_URL } from './support/stack.ts'
import { expect, test } from './support/test.ts'

// The ground the flows stand on (006 T004): when one of these fails, look at the stack, not at the pages.

test('the site runs against the local stack', async ({ page }) => {
  expect((await page.goto('/'))?.status()).toBe(200)
  const { data, error } = await asStranger().rpc('public_settings')
  expect(error).toBeNull()
  expect(data).not.toHaveLength(0)
})

test('the service refuses a direct password call and takes the same one from our server', async () => {
  const person = await makePerson()
  const direct = await asStranger().auth.signInWithPassword(person)
  expect(direct.error?.code).toBe('captcha_failed')
  expect(direct.data.session).toBeNull()

  expect((await signIn(person)).session.user.id).toBe(person.id)
})

test('a made-up robot token does not help a direct password call', async () => {
  const { email, password } = await makePerson()
  const { data, error } = await asStranger().auth.signInWithPassword({
    email,
    password,
    options: { captchaToken: 'made-up' },
  })
  // With Cloudflare out of reach the service refuses as well, with another error.
  expect(error?.status).toBeGreaterThanOrEqual(400)
  // Refused for the token, not for too many tries.
  expect(error?.status).not.toBe(429)
  expect(data.session).toBeNull()
})

test('the service signs nobody in before the address is confirmed', async () => {
  const person = await makePerson({ confirmed: false })
  await expect(signIn(person)).rejects.toMatchObject({ code: 'email_not_confirmed' })
})

test('the service makes a code of eight digits and sends nothing', async () => {
  const { email } = await makePerson()
  const made = await asServer().auth.admin.generateLink({ type: 'magiclink', email })
  expect(made.error).toBeNull()
  // Compared as a yes or no, so that a failure does not print the code.
  expect(/^\d{8}$/.test(made.data.properties?.email_otp ?? '')).toBe(true)
  expect(await mailCount(email)).toBe(0)
})

test('a made admin has finished the set-up, and the database lets them in', async () => {
  const { session, apps } = await makeAdmin()
  const { data } = await asServer().auth.getClaims(session.access_token)
  expect(data?.claims.aal).toBe('aal2')
  const database = withToken(session.access_token)
  expect((await database.rpc('my_access')).data).toBe('admin')
  const { data: counted } = await database.from('admin_apps').select('name').order('added_at')
  expect(counted?.map(({ name }) => name)).toEqual(apps.map(({ name }) => name))
})

test('an app gives three codes at once, and the service takes each', async () => {
  const admin = await makeAdmin()
  const { client } = await signIn(admin)
  const [{ id: factorId, ...app }] = admin.apps
  const codes = [await app.code(), await app.code(), await app.code()]
  expect(new Set(codes).size).toBe(3)
  for (const code of codes) {
    expect((await client.auth.mfa.challengeAndVerify({ factorId, code })).error).toBeNull()
  }
  const wrong = await client.auth.mfa.challengeAndVerify({ factorId, code: wrongCode(app) })
  expect(wrong.error?.code).toBe('mfa_verification_failed')
})

test('the people of a test can be deleted, also the last finished admin', async () => {
  const made = [await makePerson(), await makeAdmin()]
  await deletePeople()
  for (const { id } of made) {
    expect((await asServer().auth.admin.getUserById(id)).error?.code).toBe('user_not_found')
  }
  // Or `npm run test:db:parallel` would refuse to run.
  const { data } = await asServer()
    .from('admin_users')
    .select('user_id')
    .in(
      'user_id',
      made.map(({ id }) => id),
    )
  expect(data).toEqual([])
})

test('the mail catcher hands over the newest email of a kind', async () => {
  const to = newEmail()
  for (const [kind, subject] of [
    ['code', 'First'],
    ['code', 'Second'],
    ['welcome', 'Third'],
  ] as const) {
    const sent = await fetch(new URL('/api/v1/send', localStack().MAILPIT_URL), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        From: { Email: 'site@example.test' },
        To: [{ Email: to }],
        Subject: subject,
        Text: `${subject} text`,
        HTML: `<p>${subject} page</p>`,
        Tags: [kind],
      }),
    })
    expect(sent.status).toBe(200)
  }
  expect((await lastMail(to)).subject).toBe('Third')
  expect(await lastMail(to, 'code')).toEqual({
    subject: 'Second',
    text: expect.stringContaining('Second text'),
    html: expect.stringContaining('Second page'),
  })
})

test.describe('the stand-in for Microsoft', () => {
  /** Sends the browser through the service and the stand-in, and returns where it lands on our site. */
  async function returnFrom(page: Page, visitor = asServer()) {
    const { data, error } = await visitor.auth.signInWithOAuth({
      provider: 'azure',
      options: { redirectTo: `${SITE_URL}/auth/callback`, skipBrowserRedirect: true },
    })
    if (error) throw error
    await page.goto(data.url)
    return new URL(page.url())
  }

  test('signs a person in', async ({ page }) => {
    const email = newEmail()
    await nextAtMicrosoft({ email, edov: true })
    const landed = await returnFrom(page)
    const token = new URLSearchParams(landed.hash.slice(1)).get('access_token') ?? ''
    const { user } = (await asServer().auth.getUser(token)).data
    if (user) deleteLater(user.id)
    expect(`${landed.origin}${landed.pathname}`).toBe(`${SITE_URL}/auth/callback`)
    expect(user?.email).toBe(email)
    expect(user?.email_confirmed_at).toBeTruthy()
    expect(user?.app_metadata.provider).toBe('azure')
    expect(user?.identities?.[0]?.identity_data?.custom_claims).toEqual({ xms_edov: true })
  })

  test('lets a person cancel', async ({ page }) => {
    await nextAtMicrosoft({ error: 'access_denied' })
    const landed = await returnFrom(page)
    expect(landed.searchParams.get('error')).toBe('access_denied')
  })
})
