import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { codeApp, wrongCode } from './support/apps.ts'
import { bringSession, forgetSession, sessionIn } from './support/browser.ts'
import {
  addressField,
  askForEmail,
  ASKS,
  expectOldLink,
  expectSent,
  expectSignedOut,
  giveCode,
  HELP,
  isSignedIn,
  otherCode,
  pressLink,
  signInByEmail,
  TELLS,
  useUpEmails,
  whileDown,
} from './support/customer-pages.ts'
import { sql } from './support/database.ts'
import { codeIn, lastMail, linkIn, mailCount, runJobs } from './support/mail.ts'
import {
  expectAccessible,
  expectAt,
  expectFault,
  field,
  givePassword,
  heading,
  main,
  press,
  SAYS,
} from './support/pages.ts'
import { asServer, makeAdmin, makePerson, newEmail, signIn } from './support/people.ts'
import { expect, test } from './support/test.ts'

// 006 T034: accounts with a password (User Story 3, scenarios 1 to 6, 8 and 9; US7 scenarios 2 and 3; FR-008 to
// FR-011, FR-014, FR-027, SC-001, SC-007, SC-009). Changing it on the account page (scenario 7) belongs to
// account.spec.ts (T038), and a provider in scenario 8 to providers.spec.ts (T042).

test.use({ contextOptions: { reducedMotion: 'reduce' }, actionTimeout: 10_000 })
test.describe.configure({ timeout: 60_000 })

/** Words of small letters only: no kind of character is asked for. */
const goodPassword = () => `violet harbour ${randomUUID().replace(/[\d-]/g, '')} teapot`
const FAULTS = {
  short: 'Use at least 12 characters.',
  long: 'This password is too long. Use a shorter one.',
  common: 'This password is easy to guess.',
  address: 'This password is too close to your email address.',
}

type Details = { name: string; password: string; phone?: string; company?: string; news?: boolean }
const optional = { phone: /^Phone \(optional\)$/i, company: /^Company \(optional\)$/i }

/** The second screen of /signup, sent with one press. */
async function register(page: Page, code: string, { name, password, phone, company, news }: Details) {
  await field(main(page), 'Code').fill(code)
  await field(main(page), 'Name').fill(name)
  await field(main(page), 'Password').fill(password)
  if (phone !== undefined) await main(page).getByLabel(optional.phone).fill(phone)
  if (company !== undefined) await main(page).getByLabel(optional.company).fill(company)
  if (news) await newsBox(page).check()
  await press(main(page), 'Create Account')
}
const newsBox = (page: Page) =>
  main(page).getByRole('checkbox', { name: 'Send me news by email', exact: true })

async function begin(page: Page, email: string, path: '/signup' | '/reset-password', query = '') {
  await page.goto(`${path}${query}`)
  await askForEmail(page, email, path)
  await expectSent(page, email)
}

async function customer(email: string) {
  const { data, error } = await asServer()
    .from('customers')
    .select('name, phone, company, news_consent_at, password_set_at')
    .eq('email', email)
    .maybeSingle()
  if (error) throw error
  return data
}
/** They registered yesterday. A password set within minutes of that belongs to registering, and is not told. */
const sinceYesterday = (email: string) =>
  sql(
    `update auth.users set email_confirmed_at = email_confirmed_at - interval '1 day' where email = '${email}'`,
  )
/** Whether this password opens the account, asked of the service itself. */
const opens = (email: string, password: string) =>
  signIn({ email, password }).then(
    () => true,
    (error: { code?: string }) => {
      expect(error.code).toBe('invalid_credentials')
      return false
    },
  )

async function setNewPassword(page: Page, password: string) {
  await expect(heading(page)).toHaveText('Set New Password')
  await field(main(page), 'New Password').fill(password)
  await press(main(page), 'Update Password')
}

for (const scripts of [true, false]) {
  test.describe(`with scripts ${scripts ? 'on' : 'off'}`, () => {
    test.use({ javaScriptEnabled: scripts })
    const look = async (page: Page) => {
      if (scripts) await expectAccessible(page)
    }

    test('scenario 1: an address, then code, name and password in one press, and the person is in', async ({
      page,
      context,
    }) => {
      const [email, password] = [newEmail(), goodPassword()]
      await page.goto('/signup?next=/contact')
      await expect(heading(page)).toHaveText('Create Account')
      // US7 scenario 3.
      await expect(main(page)).toContainText(/\bbook\b[^.]*\bwithout (one|an account)\b/i)
      await expect(main(page).getByRole('link', { name: 'Sign In', exact: true })).toHaveAttribute(
        'href',
        /^\/login(\?|$)/,
      )
      await expect(field(main(page), 'Password')).toHaveCount(0)
      await look(page)
      await askForEmail(page, email, '/signup')
      await expectAt(page, '/signup', new URL(page.url()).searchParams.get('next') ?? undefined)
      await expectSent(page, email)

      for (const [label, autocomplete] of [
        ['Code', 'one-time-code'],
        ['Name', 'name'],
        ['Password', 'new-password'],
        [optional.phone, 'tel'],
        [optional.company, 'organization'],
      ] as const) {
        const input = main(page).getByLabel(label, { exact: true })
        await expect(input).toHaveAttribute('autocomplete', autocomplete)
      }
      await expect(newsBox(page)).not.toBeChecked()
      await expect(main(page)).toContainText(/privacy notice/i)
      await look(page)
      // FR-008: nothing but the address so far, and no customer.
      expect(await customer(email)).toBeNull()

      const mail = await lastMail(email, 'sign_up')
      expect(mail.subject).toBe('Confirm your email address')
      await register(page, codeIn(mail), {
        name: 'Test Person',
        password,
        phone: '555 0100',
        company: 'Example Company',
        news: true,
      })
      await expectAt(page, '/contact')
      expect((await sessionIn(context))?.user.email).toBe(email)
      expect(await customer(email)).toEqual({
        name: 'Test Person',
        phone: '555 0100',
        company: 'Example Company',
        news_consent_at: expect.any(String),
        password_set_at: expect.any(String),
      })
      expect(await opens(email, password)).toBe(true)

      await runJobs()
      await lastMail(email, 'welcome')
      expect(await mailCount(email, 'welcome')).toBe(1)
      // The first password is part of registering.
      expect(await mailCount(email, 'password_changed')).toBe(0)
    })

    test('scenario 2: a weak password is refused beside the field, and the code is not used up', async ({
      page,
      context,
    }) => {
      const email = newEmail()
      await begin(page, email, '/signup')
      const code = codeIn(await lastMail(email, 'sign_up'))
      const input = field(main(page), 'Password')
      for (const [password, sentence] of [
        ['short', FAULTS.short],
        ['password1234', FAULTS.common],
        [email.slice(0, 20), FAULTS.address],
        // 40 characters, and more bytes than the service can hold.
        ['äöüß'.repeat(10), FAULTS.long],
      ] as const) {
        await register(page, code, { name: 'Test Person', password, phone: '555 0100' })
        await expectFault(input, sentence, { scripts })
        // FR-027: the rest stays, but no code.
        await expect(field(main(page), 'Name')).toHaveValue('Test Person')
        await expect(main(page).getByLabel(optional.phone)).toHaveValue('555 0100')
        await expect(field(main(page), 'Code')).toHaveValue('')
        expect(await isSignedIn(context)).toBe(false)
      }
      await look(page)
      await register(page, otherCode(code), { name: 'Test Person', password: goodPassword() })
      await expectFault(field(main(page), 'Code'), SAYS.wrongCode, { scripts })
      await expect(input).toHaveValue('')

      await register(page, code, { name: 'Test Person', password: goodPassword(), phone: '' })
      await expectAt(page, '/customer')
      expect(await customer(email)).toMatchObject({ phone: null, company: null, news_consent_at: null })
    })

    test('scenario 3: registering with an address that has an account signs in to that account', async ({
      page,
      context,
    }) => {
      const person = await makePerson()
      await sql(`update public.customers set name = 'First Name' where email = '${person.email}'`)
      const password = goodPassword()
      await begin(page, person.email, '/signup')
      const mail = await lastMail(person.email, 'account_exists')
      expect(mail.subject).toBe('You already have an account')
      expect(await mailCount(person.email)).toBe(1)
      await register(page, codeIn(mail), { name: 'Other Name', password, company: 'Example Company' })

      await expect(main(page)).toContainText(TELLS.hadAccount)
      await look(page)
      expect((await sessionIn(context))?.user.id).toBe(person.id)
      expect(await customer(person.email)).toMatchObject({ name: 'First Name', company: null })
      expect(await opens(person.email, person.password)).toBe(true)
      expect(await opens(person.email, password)).toBe(false)
    })

    test('scenarios 5 and 6: a forgotten password is replaced with the code of an email', async ({
      page,
      context,
      newVisitor,
    }) => {
      const person = await makePerson()
      await sinceYesterday(person.email)
      const password = goodPassword()
      const other = await newVisitor()
      await bringSession(other.context(), (await signIn(person)).session)

      await page.goto('/login?next=/contact')
      await main(page).getByRole('link', { name: 'Forgot password?', exact: true }).click()
      await expectAt(page, '/reset-password', '/contact')
      await expect(heading(page)).toHaveText('Reset Password')
      await expect(main(page)).toContainText(/one hour/)
      await look(page)
      await askForEmail(page, person.email, '/reset-password')
      await expectSent(page, person.email)
      await look(page)
      const mail = await lastMail(person.email, 'reset')
      await giveCode(page, otherCode(codeIn(mail)), 'Continue')
      await expectFault(field(main(page), 'Code'), SAYS.wrongCode, { scripts })
      await giveCode(page, codeIn(mail), 'Continue')

      await setNewPassword(page, 'short')
      await expectFault(field(main(page), 'New Password'), FAULTS.short, { scripts })
      await expect(field(main(page), 'New Password')).toHaveAttribute('autocomplete', 'new-password')
      await look(page)
      expect(await isSignedIn(other.context())).toBe(true)
      await setNewPassword(page, password)

      await expectAt(page, '/contact')
      expect(await isSignedIn(context)).toBe(true)
      expect(await isSignedIn(other.context())).toBe(false)
      expect(await opens(person.email, password)).toBe(true)
      expect(await opens(person.email, person.password)).toBe(false)
      await runJobs()
      expect((await lastMail(person.email, 'password_changed')).subject).toBe('Your password was changed')
      expect(await mailCount(person.email, 'password_changed')).toBe(1)
    })

    test('scenario 5: the link of the email leads to the new password, also on another device', async ({
      page,
      newVisitor,
    }) => {
      const person = await makePerson()
      const password = goodPassword()
      await begin(page, person.email, '/reset-password')
      const link = linkIn(await lastMail(person.email, 'reset'))

      const other = await newVisitor({ javaScriptEnabled: scripts })
      await pressLink(other, link, 'Continue')
      await expectAt(other, '/reset-password', '/customer')
      await setNewPassword(other, password)
      await expectAt(other, '/customer')
      expect(await opens(person.email, password)).toBe(true)

      // Used: a new one comes with one press, and is for a new password again.
      const late = await newVisitor({ javaScriptEnabled: scripts })
      await expectOldLink(late, link)
      await press(main(late), 'Send a new one')
      await expectSent(late, person.email)
      await expect.poll(() => mailCount(person.email, 'reset')).toBe(2)
      await giveCode(late, codeIn(await lastMail(person.email, 'reset')), 'Continue')
      await expect(field(main(late), 'New Password')).toBeEditable()
    })
  })
}

test('the meter gives advice while a password is typed', async ({ page }) => {
  const email = newEmail()
  await begin(page, email, '/signup')
  const input = field(main(page), 'Password')
  await expect(input).toHaveAccessibleDescription(/At least 12 characters/)
  await input.pressSequentially('violet')
  await expect(input).toHaveAccessibleDescription(/6 more characters needed/)
  await input.pressSequentially(' harbour teapot')
  await expect(input).toHaveAccessibleDescription(/Strong/)
  await main(page).getByRole('button', { name: 'Show password', exact: true }).click()
  await expect(input).toHaveAttribute('type', 'text')
})

test('scenario 4: a registration that was not finished opens with the email, not with a password', async ({
  page,
  newVisitor,
}) => {
  const email = newEmail()
  await begin(page, email, '/signup')
  const mail = await lastMail(email, 'sign_up')
  await expectSignedOut(page)

  const later = await newVisitor()
  await later.goto('/login')
  await givePassword(later, { email, password: goodPassword() })
  await expectFault(field(main(later), 'Password'), SAYS.wrongPassword)
  await expectSignedOut(later)

  await pressLink(later, linkIn(mail))
  await expectAt(later, '/customer')
  expect(await customer(email)).toMatchObject({ name: null, password_set_at: null })
})

test('somebody without a password sets one with an email, and is told', async ({ page, context }) => {
  const email = newEmail()
  await page.goto('/login')
  await signInByEmail(page, email)
  await expectAt(page, '/customer')
  await context.clearCookies()
  await sinceYesterday(email)

  const password = goodPassword()
  await begin(page, email, '/reset-password')
  await giveCode(page, codeIn(await lastMail(email, 'reset')), 'Continue')
  await setNewPassword(page, password)
  await expectAt(page, '/customer')
  expect(await opens(email, password)).toBe(true)
  await runJobs()
  await lastMail(email, 'password_changed')
})

test('an admin sets a new password only with an app code too', async ({ page }) => {
  const admin = await makeAdmin()
  const password = goodPassword()
  await begin(page, admin.email, '/reset-password')
  await giveCode(page, codeIn(await lastMail(admin.email, 'reset')), 'Continue')
  const appCode = field(main(page), 'App code')
  await appCode.fill(wrongCode(...admin.apps))
  await setNewPassword(page, password)
  await expectFault(appCode, SAYS.wrongCode)
  expect(await opens(admin.email, admin.password)).toBe(true)

  await appCode.fill(await codeApp(admin.apps[0].secret).code())
  await setNewPassword(page, password)
  // The mailbox and the phone are not yet the admin area.
  await expect(page).toHaveURL((url) => url.pathname === '/login/admin')
  expect(await opens(admin.email, password)).toBe(true)
})

test.describe("scenario 8: a stranger begins with somebody else's address", () => {
  for (const way of ['code', 'link', 'registering'] as const) {
    test(`and the owner comes with a ${way}: nothing of the stranger is left`, async ({
      page,
      newVisitor,
    }) => {
      // By a direct call in the past: an account that waits for its confirmation, with the stranger's password.
      const prepared = await makePerson({ confirmed: false })
      const { email } = prepared
      await asServer().auth.admin.updateUserById(prepared.id, { user_metadata: { name: 'Stranger' } })
      // And on our page, with a guessed code.
      const typed = { name: 'Stranger', password: goodPassword(), company: 'Stranger Company' }
      const stranger = await newVisitor()
      await begin(stranger, email, '/signup')
      const first = await lastMail(email, 'sign_up')
      await register(stranger, otherCode(codeIn(first)), typed)
      await expectFault(field(main(stranger), 'Code'), SAYS.wrongCode)

      const own = goodPassword()
      if (way === 'code') {
        await page.goto('/login')
        await signInByEmail(page, email)
      } else if (way === 'link') {
        await pressLink(page, linkIn(first))
      } else {
        await begin(page, email, '/signup')
        await expect.poll(() => mailCount(email, 'sign_up')).toBe(2)
        await register(page, codeIn(await lastMail(email, 'sign_up')), { name: 'Owner', password: own })
      }
      await expectAt(page, '/customer')

      expect(await customer(email)).toMatchObject({
        name: way === 'registering' ? 'Owner' : null,
        company: null,
      })
      for (const password of [prepared.password, typed.password]) {
        expect(await opens(email, password)).toBe(false)
      }
      if (way === 'registering') expect(await opens(email, own)).toBe(true)
      // The screen that the stranger still has open leads nowhere.
      await register(stranger, codeIn(first), typed)
      await expectFault(field(main(stranger), 'Code'), SAYS.wrongCode)
      expect(await isSignedIn(stranger.context())).toBe(false)
    })
  }
})

test('an old tab for a new password does not change the one of somebody who signed in since', async ({
  page,
  context,
}) => {
  const [first, second] = [await makePerson(), await makePerson()]
  const password = goodPassword()
  await begin(page, first.email, '/reset-password')
  await giveCode(page, codeIn(await lastMail(first.email, 'reset')), 'Continue')
  await expect(main(page)).toContainText(`New password for ${first.email}`)

  const tab = await context.newPage()
  await forgetSession(context)
  await tab.goto('/login')
  await givePassword(tab, second)
  await expectAt(tab, '/customer')

  await setNewPassword(page, password)
  await expect(main(page)).toContainText(
    'Somebody else has signed in in this browser. Please ask for a new email.',
  )
  expect((await sessionIn(context))?.user.id).toBe(second.id)
  for (const person of [first, second]) {
    expect(await opens(person.email, person.password)).toBe(true)
    expect(await opens(person.email, password)).toBe(false)
  }
})

test('scenario 9: after a wrong password the other ways stand beside the message', async ({ page }) => {
  const person = await makePerson()
  await page.goto('/login')
  await givePassword(page, { ...person, password: goodPassword() })
  await expectFault(field(main(page), 'Password'), SAYS.wrongPassword)
  for (const name of ['Forgot password?', 'Create an account']) {
    await expect(main(page).getByRole('link', { name, exact: true })).toBeVisible()
  }
  await expect(main(page).getByRole('button', { name: ASKS['/login'], exact: true })).toBeVisible()
})

for (const path of ['/signup', '/reset-password'] as const) {
  test(`${path} says when email cannot be sent, and when the service is down`, async ({ page }) => {
    const email = newEmail()
    await page.goto(path)
    await whileDown(async () => {
      await askForEmail(page, email, path)
      await expect(main(page)).toContainText(TELLS.down, { timeout: 15_000 })
    })
    await expect(main(page)).toContainText(HELP)
    await useUpEmails()
    await press(main(page), ASKS[path])
    await expect(main(page)).toContainText(TELLS.usedUp)
    await expect(addressField(page, ASKS[path])).toHaveValue(email)
  })
}
