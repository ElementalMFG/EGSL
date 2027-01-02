import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { addressField, ASKS, isSignedIn, signInByEmail } from './support/customer-pages.ts'
import { sql } from './support/database.ts'
import { lastMail, mailCount, runJobs } from './support/mail.ts'
import { expectAccessible, expectAt, main, press } from './support/pages.ts'
import { makePerson, newEmail, signIn } from './support/people.ts'
import { type Microsoft, nextAtMicrosoft } from './support/provider.ts'
import { expect, test } from './support/test.ts'

// 006 T042: signing in with Microsoft by way of our pages (User Story 4, scenarios 1 to 5; User Story 3 scenario 8;
// FR-012, research R9). A stand-in plays Microsoft. Google shares the code and is tried by hand; it is not set up
// here. What the service itself refuses is in provider-identity.spec.ts, every answer of it in
// tests/auth/service.test.ts, the switch in tests/env/env.test.ts, the warning of a key's end in tests/jobs/run.test.ts.

test.use({ contextOptions: { reducedMotion: 'reduce' }, actionTimeout: 10_000 })
test.describe.configure({ timeout: 60_000 })

const MICROSOFT = 'Continue with Microsoft'
const TELLS = {
  cancelled: 'Signing in was cancelled.',
  // Fixed in contracts/pages.md.
  unconfirmed: 'This account has no confirmed email address. Sign in with a link by email instead.',
  startAgain: 'That took too long. Please try again.',
}

async function comeFromMicrosoft(page: Page, person: Microsoft, from = '/login?next=/contact') {
  await nextAtMicrosoft(person)
  await page.goto(from)
  await press(main(page), MICROSOFT)
}
/** Back on the sign-in page, as nobody, with the reason and every way in. */
async function expectRefused(page: Page, sentence: string) {
  await expect(page).toHaveURL((url) => url.pathname === '/login')
  await expect(main(page)).toContainText(sentence)
  await expect(addressField(page, ASKS['/login'])).toBeEditable()
  expect(await isSignedIn(page.context())).toBe(false)
}
/** The accounts with this address, and their ways in. */
const accounts = (email: string) =>
  sql(`select u.id, (select string_agg(i.provider, ',' order by i.provider) from auth.identities i where i.user_id = u.id)
    from auth.users u where u.email = '${email}'`)

test('scenario 5: only a provider that is set up has a button', async ({ page }) => {
  for (const path of ['/login', '/signup']) {
    await page.goto(path)
    await expect(main(page).getByRole('button', { name: MICROSOFT, exact: true })).toBeVisible()
    await expect(main(page).getByText(/Google|Apple/)).toHaveCount(0)
    await expectAccessible(page)
  }
})

for (const scripts of [true, false]) {
  test.describe(`with scripts ${scripts ? 'on' : 'off'}`, () => {
    test.use({ javaScriptEnabled: scripts })

    test('scenario 1: somebody new is signed in, back where they were, and has a name', async ({
      page,
      context,
    }) => {
      const [email, name] = [newEmail(), `Test ${randomUUID().slice(0, 8)}`]
      await comeFromMicrosoft(page, { email, name, edov: true })
      await expectAt(page, '/contact')
      expect(await isSignedIn(context)).toBe(true)
      expect(await sql(`select name from public.customers where email = '${email}'`)).toEqual([name])
    })

    test('scenario 4: who cancels is back on the sign-in page, and can try again', async ({ page }) => {
      await comeFromMicrosoft(page, { error: 'access_denied' })
      await expectRefused(page, TELLS.cancelled)
      if (scripts) await expectAccessible(page)
      await nextAtMicrosoft({ email: newEmail(), edov: true })
      await press(main(page), MICROSOFT)
      await expect(page).toHaveURL((url) => ['/contact', '/customer'].includes(url.pathname))
      expect(await isSignedIn(page.context())).toBe(true)
    })
  })
}

test('scenario 2: a confirmed address leads to the same account, and one email tells of the new way in', async ({
  page,
  newVisitor,
}) => {
  const person = await makePerson()
  for (const browser of [page, await newVisitor()]) {
    await comeFromMicrosoft(browser, { email: person.email, edov: true })
    await expectAt(browser, '/contact')
  }
  expect(await accounts(person.email)).toEqual([`${person.id}|azure,email`])
  // The password goes on working.
  expect((await signIn(person)).session.user.id).toBe(person.id)

  await runJobs()
  const mail = await lastMail(person.email, 'provider_added')
  expect(mail.subject).toBe('A new way to sign in was added')
  expect(mail.text).toContain('Microsoft')
  expect(mail.text).toContain('If it was not you')
  expect(await mailCount(person.email, 'provider_added')).toBe(1)
})

test('scenario 3: a Microsoft account without an address signs nobody in', async ({ page }) => {
  await comeFromMicrosoft(page, { email: null })
  await expectRefused(page, TELLS.unconfirmed)
})

test('scenario 3: an address that Microsoft does not confirm opens nothing, and its owner gets in by email', async ({
  page,
}) => {
  const owner = await makePerson()
  await comeFromMicrosoft(page, { email: owner.email })
  await expectRefused(page, TELLS.unconfirmed)
  await expectAccessible(page)
  expect(await accounts(owner.email)).toEqual([`${owner.id}|email`])

  await signInByEmail(page, owner.email)
  await expect.poll(() => isSignedIn(page.context())).toBe(true)
})

test('US3 scenario 8: what a stranger began with this address is not in the account of its owner', async ({
  page,
}) => {
  const begun = await makePerson({ confirmed: false })
  await comeFromMicrosoft(page, { email: begun.email, edov: true })
  await expectAt(page, '/contact')
  expect(await accounts(begun.email)).toHaveLength(1)
  // The password is the stranger's.
  await expect(signIn(begun)).rejects.toMatchObject({ code: 'invalid_credentials' })
})

// The address stays in the history of the browser, and a stranger can send one with a code of their own.
test('an answer that this browser did not ask for signs nobody in', async ({ page }) => {
  await page.goto(`/auth/callback?code=${randomUUID()}`)
  await expectRefused(page, TELLS.startAgain)
})
