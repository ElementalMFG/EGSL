import { randomUUID } from 'node:crypto'
import type { Locator, Page } from '@playwright/test'
import { wrongCode } from './support/apps.ts'
import { bringSession, sessionIn } from './support/browser.ts'
import { askForEmail, expectSent, giveCode, isSignedIn } from './support/customer-pages.ts'
import { idList, sql } from './support/database.ts'
import { codeIn, lastMail, linkIn, mailCount, runJobs } from './support/mail.ts'
import {
  expectAccessible,
  expectAt,
  expectFault,
  field,
  heading,
  main,
  PHONE,
  press,
  SAYS,
  says,
  signInAsAdmin,
} from './support/pages.ts'
import {
  goodPassword,
  linkSession,
  makeAdmin,
  makePerson,
  newEmail,
  opens,
  type Person,
  signIn,
} from './support/people.ts'
import { expect, test } from './support/test.ts'

// 006 T038: the account page (User Story 7 scenarios 2 and 4, User Story 6 scenario 4, User Story 3 scenario 7;
// FR-011, FR-015, FR-016, FR-027, research R14) and the customer search for staff (FR-021). US7 scenario 1, the
// header, and the one welcome email are in email.spec.ts, scenario 3 in password.spec.ts.

test.use({ contextOptions: { reducedMotion: 'reduce' }, actionTimeout: 10_000 })
test.describe.configure({ timeout: 60_000 })

const WRONG_CURRENT = 'Your current password is not right.'
/** For staff: nothing about the code in it. */
const staffSent = (address: string) =>
  `An email is on its way to ${address}. If no new one comes, they can use the newest one they have, or ask for one later.`

/** As a text of SQL, whatever it holds. */
const quoted = (text: string) => `'${text.replaceAll("'", "''")}'`

/** Somebody who chose a password some time ago: for an account made from outside, the database cannot know that. */
async function personWithPassword(): Promise<Person> {
  const person = await makePerson()
  await choseOne(person)
  return person
}
const choseOne = ({ id }: Pick<Person, 'id'>) =>
  sql(`update public.customers set password_set_at = now() - interval '1 day' where id in (${idList([id])})`)

/** As the service keeps it after somebody came from Microsoft, with a proven address. It cannot read empty times. */
const addMicrosoft = ({ id, email }: Person) =>
  sql(`insert into auth.identities (provider_id, user_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values ('${randomUUID()}', ${idList([id])}, 'azure',
      '{"email": "${email}", "email_verified": true, "custom_claims": {"xms_edov": true}}', now(), now(), now())`)

/** The account page in this browser, signed in with the password by way of the service. */
async function openAccount(page: Page, person: Person) {
  await bringSession(page.context(), (await signIn(person)).session)
  await page.goto('/customer')
  await expect(heading(page)).toHaveText('My Account')
}
const part = (page: Page, name: string) => main(page).getByRole('region', { name, exact: true })

// The account page -----------------------------------------------------------------------------------------

test('the account page says whose account it is, and has every part of FR-015', async ({ page }) => {
  const person = await personWithPassword()
  await addMicrosoft(person)
  await openAccount(page, person)
  // R14: a stranger can send a link to an account of their own. Not only in the menu of the header.
  await expect(main(page).getByText(person.email).first()).toBeVisible()

  const ways = part(page, 'Ways to sign in').getByRole('listitem')
  for (const way of [/email/i, /password/i, /Microsoft/]) {
    await expect(ways.filter({ hasText: way }).first()).toBeVisible()
  }
  await expect(ways.filter({ hasText: 'Google' })).toHaveCount(0)
  await expect(field(main(page), 'Name')).toBeVisible()
  await expect(field(main(page), 'New Password')).toBeVisible()
  await expect(part(page, 'Your last sign-ins')).toBeVisible()
  await expect(
    main(page).getByRole('button', { name: 'Sign out everywhere else', exact: true }),
  ).toBeVisible()
  await expectAccessible(page)
})

test('US7 scenario 2: the first steps lead to pages that exist', async ({ page }) => {
  await openAccount(page, await makePerson())
  const links = part(page, 'First steps').getByRole('link')
  await expect(links.first()).toBeVisible()
  const paths = await links.evaluateAll((all) => all.map((link) => link.getAttribute('href') ?? ''))
  for (const path of paths) {
    expect(path, 'a page of this site').toMatch(/^\/(?!\/)/)
    expect((await page.request.get(path)).status(), path).toBe(200)
  }
})

for (const scripts of [true, false]) {
  test.describe(`with scripts ${scripts ? 'on' : 'off'}`, () => {
    test.use({ javaScriptEnabled: scripts })

    test('US7 scenario 4: an account without a name is asked for it, and nothing is blocked', async ({
      page,
    }) => {
      const person = await makePerson()
      await openAccount(page, person)
      const name = field(main(page), 'Name')
      const stored = () => sql(`select name from public.customers where id in (${idList([person.id])})`)
      await expect(name).toHaveValue('')
      await expect(name).toHaveAttribute('autocomplete', 'name')
      await expect(main(page)).toContainText(/your name/i)
      await expect(part(page, 'First steps')).toBeVisible()
      expect((await page.request.get('/contact')).status()).toBe(200)

      await name.fill('x'.repeat(121))
      await press(main(page), 'Save')
      await expectFault(name, 'Please use at most 120 characters.', { scripts, keeps: 'x'.repeat(121) })

      // Somebody can write anything into it, and it stays a text.
      const typed = `<b>Test</b> O'Person & "Co"`
      await name.fill(`  ${typed} `)
      await press(main(page), 'Save')
      // Who leaves before the answer finds what they typed put back (R14), and not what was stored.
      await expect(main(page).getByRole('status').filter({ hasText: /saved/i })).toBeVisible()
      await expect.poll(stored).toEqual([typed])
      await page.goto('/customer')
      await expect(name).toHaveValue(typed)
    })

    test('US3 scenario 7: the current password is asked for a new one', async ({
      page,
      context,
      newVisitor,
    }) => {
      const person = await personWithPassword()
      const password = goodPassword()
      const other = await newVisitor()
      await bringSession(other.context(), (await signIn(person)).session)
      await openAccount(page, person)
      const [current, next] = [field(main(page), 'Current Password'), field(main(page), 'New Password')]
      await expect(current).toHaveAttribute('autocomplete', 'current-password')
      await expect(next).toHaveAttribute('autocomplete', 'new-password')
      // Only admins have one.
      await expect(field(main(page), 'App code')).toHaveCount(0)

      const change = async (from: string, to: string) => {
        await current.fill(from)
        await next.fill(to)
        await press(main(page), 'Change Password')
      }
      await change('not the password', password)
      await expectFault(current, WRONG_CURRENT, { scripts })
      await expect(next).toHaveValue('')
      await change('', password)
      await expectFault(current, 'Please enter your password.', { scripts })
      await change(person.password, 'short')
      await expectFault(next, 'Use at least 12 characters.', { scripts })
      await change(person.password, person.password)
      // Another sentence than before, so this is the answer to this try.
      await expect(next).not.toHaveAccessibleDescription(says('Use at least 12 characters.'))
      await expect(next).toHaveAttribute('aria-invalid', 'true')
      expect(await opens(person.email, person.password)).toBe(true)
      expect(await isSignedIn(other.context())).toBe(true)

      await change(person.password, password)
      await expect(main(page)).toContainText('Your password was changed')
      expect(await opens(person.email, password)).toBe(true)
      expect(await opens(person.email, person.password)).toBe(false)
      // US3 scenario 6: here the person stays, everywhere else they do not, and they hear of it.
      expect(await isSignedIn(context)).toBe(true)
      expect(await isSignedIn(other.context())).toBe(false)
      await runJobs()
      await lastMail(person.email, 'password_changed')
      expect(await mailCount(person.email, 'password_changed')).toBe(1)
    })

    test('US3 scenario 7: somebody without a password sets one after a code by email', async ({
      page,
      context,
    }) => {
      const person = await makePerson()
      await bringSession(context, await linkSession(person))
      await page.goto('/customer')
      await expect(field(main(page), 'Current Password')).toHaveCount(0)
      await expect(
        part(page, 'Ways to sign in')
          .getByRole('listitem')
          .filter({ hasText: /^Password/ }),
      ).toHaveCount(0)
      await main(page).getByRole('link', { name: 'Set a password', exact: true }).click()
      await expectAt(page, '/reset-password', '/customer')
      await askForEmail(page, person.email, '/reset-password')
      await expectSent(page, person.email)
      await giveCode(page, codeIn(await lastMail(person.email, 'reset')), 'Continue')
      const password = goodPassword()
      await field(main(page), 'New Password').fill(password)
      await press(main(page), 'Update Password')
      await expectAt(page, '/customer')
      expect(await opens(person.email, password)).toBe(true)
      await expect(field(main(page), 'Current Password')).toBeVisible()
    })

    test('"Sign out everywhere else" ends every other session and keeps this one', async ({
      page,
      context,
      newVisitor,
    }) => {
      const [person, stranger] = [await makePerson(), await makePerson()]
      const [first, second, foreign] = [await newVisitor(), await newVisitor(), await newVisitor()]
      for (const [device, who] of [
        [first, person],
        [second, person],
        [foreign, stranger],
      ] as const) {
        await bringSession(device.context(), (await signIn(who)).session)
      }
      await openAccount(page, person)
      await press(main(page), 'Sign out everywhere else')
      await expect(main(page)).toContainText('All other devices were signed out')
      for (const device of [first, second]) expect(await isSignedIn(device.context())).toBe(false)
      expect(await isSignedIn(context)).toBe(true)
      expect(await isSignedIn(foreign.context())).toBe(true)
    })

    // The menu of the header comes by script, so without them this is the only way out.
    test('signing out on the account page is for this device only', async ({ page, context, newVisitor }) => {
      const person = await makePerson()
      const other = await newVisitor()
      await bringSession(other.context(), (await signIn(person)).session)
      await openAccount(page, person)
      await press(main(page), 'Sign out')
      await expect(page).toHaveURL((url) => url.pathname === '/login')
      expect(await sessionIn(context)).toBeNull()
      expect(await isSignedIn(other.context())).toBe(true)
      await page.goBack()
      await expect(page.getByText(person.email)).toHaveCount(0)
    })
  })
}

test('US3 scenario 7: an admin also gives an app code for a new password', async ({ page, context }) => {
  const admin = await makeAdmin()
  await choseOne(admin)
  await bringSession(context, admin.session)
  await page.goto('/customer')
  const password = goodPassword()
  const code = field(main(page), 'App code')
  const change = async (current: string, appCode: string) => {
    await field(main(page), 'Current Password').fill(current)
    await field(main(page), 'New Password').fill(password)
    await code.fill(appCode)
    await press(main(page), 'Change Password')
  }
  await change(admin.password, wrongCode(...admin.apps))
  await expectFault(code, SAYS.wrongCode)
  const right = await admin.apps[0].code()
  await change('not the password', right)
  await expectFault(field(main(page), 'Current Password'), WRONG_CURRENT)
  expect(await opens(admin.email, admin.password)).toBe(true)
  // The code was not used up by that.
  await change(admin.password, right)
  await expect(main(page)).toContainText('Your password was changed')
  expect(await opens(admin.email, password)).toBe(true)
  expect(await isSignedIn(context)).toBe(true)
})

test('US6 scenario 4: the last 20 sign-ins with time, way, device and result, newest first', async ({
  page,
}) => {
  const [person, stranger] = [await personWithPassword(), await makePerson()]
  const [mine, foreign] = [idList([person.id]), idList([stranger.id])]
  // 25 of them, a minute apart. Number 1 is the newest.
  await sql(`insert into public.sign_in_events (at, kind, result, user_id, ip, device)
    select now() - interval '1 day' - n * interval '1 minute',
           (array['password', 'code', 'link', 'azure'])[n % 4 + 1],
           (array['ok', 'wrong', 'paused'])[n % 3 + 1], ${mine}, '198.18.0.1', 'Test browser ' || n
      from generate_series(1, 25) n`)
  // Newer, and no sign-ins of this person.
  await sql(`insert into public.sign_in_events (kind, result, user_id, ip, device) values
    ('password_set', 'ok', ${mine}, '198.18.0.1', 'Not a sign-in'),
    ('sign_out_everywhere', 'ok', ${mine}, '198.18.0.1', 'Not a sign-in'),
    ('password', 'refused', ${mine}, '198.18.0.1', 'Not finished'),
    ('password', 'ok', ${foreign}, '198.18.0.2', 'Somebody else')`)
  await openAccount(page, person)

  const table = main(page).getByRole('table', { name: 'Your last sign-ins', exact: true })
  await expect(table.getByRole('columnheader')).toHaveText(['When', 'How', 'Device', 'Result'])
  const rows = table.getByRole('row').filter({ hasText: 'Test browser' })
  await expect(rows).toHaveCount(20)
  await expect(table.getByRole('row')).toHaveCount(21)
  await expect(rows.first()).toContainText('Test browser 1')
  await expect(rows.last()).toContainText('Test browser 20')
  const words = [
    ['Code from an email', 'Wrong'],
    ['Link from an email', 'Paused'],
    ['Microsoft', 'Signed in'],
    ['Password', 'Wrong'],
  ]
  for (const [index, [way, result]] of words.entries()) {
    const row = rows.nth(index)
    await expect(row).toContainText(way ?? '')
    await expect(row).toContainText(result ?? '')
    await expect(row).toContainText(/\d{4}, \d{1,2}:\d{2} [AP]M/)
  }
  await expect(main(page)).not.toContainText(/Somebody else|Not a sign-in|Not finished/)
  await expectAccessible(page)
})

// The customer search (FR-021) ---------------------------------------------------------------------------

const searchField = (page: Page) => main(page).getByLabel('Search customers', { exact: true })
async function search(page: Page, text: string) {
  await searchField(page).fill(text)
  await press(main(page), 'Search')
  // The page that answers keeps what was typed.
  await expect(searchField(page)).toHaveValue(text)
}
const results = (page: Page) => main(page).getByRole('table', { name: 'Customers', exact: true })
const rowOf = (page: Page, { email }: Pick<Person, 'email'>): Locator =>
  results(page).getByRole('row').filter({ hasText: email })
const expectFound = async (page: Page, people: Pick<Person, 'email'>[]) => {
  for (const person of people) await expect(rowOf(page, person)).toHaveCount(1)
  // And the row of the headings.
  await expect(results(page).getByRole('row')).toHaveCount(people.length + 1)
}
const expectNobody = async (page: Page) => {
  await expect(main(page)).toContainText('No customers found')
  await expect(main(page)).not.toContainText('@example.test')
}

async function customer(fields: { name?: string; phone?: string; company?: string } = {}) {
  const person = await makePerson()
  const set = Object.entries(fields).map(([column, text]) => `${column} = ${quoted(text)}`)
  if (set.length > 0) {
    await sql(`update public.customers set ${set.join(', ')} where id in (${idList([person.id])})`)
  }
  return person
}
/** 32 letters that nobody else in the database has. Without its digits an id can be as short as four letters. */
const unique = () =>
  randomUUID()
    .replaceAll('-', '')
    .replace(/\d/g, (digit) => 'ghijklmnop'.charAt(Number(digit)))
async function openSearch(page: Page) {
  const admin = await makeAdmin()
  await bringSession(page.context(), admin.session)
  await page.goto('/admin/customers')
  await expect(heading(page)).toHaveText('Customers')
  return admin
}

test('the dashboard and the menu lead to the customer search', async ({ page }) => {
  const admin = await makeAdmin()
  await signInAsAdmin(page, admin, admin.apps[0])
  await main(page).getByRole('link', { name: 'Customers' }).first().click()
  await expectAt(page, '/admin/customers')
  // The address changes first, while grey blocks still stand in for the page.
  await expect(heading(page)).toHaveText('Customers')
  const nav = page.getByRole('navigation', { name: 'Admin', exact: true })
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Customers')
  await expectAccessible(page)
})

for (const scripts of [true, false]) {
  test(`staff find a customer by a part of the name or the email address, in any letter case, with scripts ${scripts ? 'on' : 'off'}`, async ({
    newVisitor,
  }) => {
    const page = await newVisitor({ javaScriptEnabled: scripts })
    const name = unique()
    const person = await customer({ name: `Test ${name} Person` })
    const other = await customer({ name: `Test ${unique()}` })
    await openSearch(page)
    for (const text of [
      `Test ${name} Person`,
      name.slice(1, -1),
      name.toUpperCase(),
      person.email,
      person.email.slice(3, 30).toUpperCase(),
      `  ${name} `,
    ]) {
      await searchField(page).fill(text)
      await press(main(page), 'Search')
      await expectFound(page, [person])
    }
    const row = rowOf(page, person)
    for (const text of [`Test ${name} Person`, person.email]) await expect(row).toContainText(text)
    await expect(main(page)).not.toContainText(other.email)
    if (scripts) await expectAccessible(page)
  })
}

test('a search without a result says so', async ({ page }) => {
  await customer({ name: `Test ${unique()}` })
  await openSearch(page)
  await search(page, unique())
  await expectNobody(page)
  await expectAccessible(page)
})

test('special characters are letters like any other, and never a pattern or a part of the question', async ({
  page,
}) => {
  const mark = unique()
  // Each pair differs only where a pattern would match both.
  const pairs = [
    [`${mark}a%z`, `${mark}aXz`],
    [`${mark}b_z`, `${mark}bXz`],
    [`${mark}c*z`, `${mark}cXz`],
    [`${mark}d\\z`, `${mark}dz`],
    [`${mark}e,name.ilike.z`, `${mark}eXz`],
    [`${mark}f (Test) "Co" & 'Sons'.`, `${mark}fXz`],
  ] as const
  const people = []
  for (const [special, plain] of pairs) {
    people.push([special, await customer({ name: special }), await customer({ name: plain })] as const)
  }
  await openSearch(page)
  for (const [special, person] of people) {
    await test.step(special.slice(mark.length), async () => {
      await search(page, special)
      await expectFound(page, [person])
    })
  }
  for (const text of ['%%%', '___', '***', `${mark}%`, `${mark},email.ilike.*`, `${mark})`, '\\', '"']) {
    await test.step(text.replace(mark, '…'), async () => {
      await search(page, text)
      // No error page either. The quote and the backslash stand in one of the names.
      if (text === '\\' || text === '"') await expect(results(page)).toBeVisible()
      else await expectNobody(page)
    })
  }
})

test('at most 20 customers are shown, and at 20 a hint that there may be more', async ({ page }) => {
  const mark = unique()
  const emails = Array.from({ length: 21 }, newEmail)
  const list = (some: string[]) => some.map(quoted).join(', ')
  // By SQL, as 21 accounts by way of the service take long. The service reads the empty texts.
  await sql(`insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new)
    select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', e, now(), now(),
           now(), '', '', '', ''
      from unnest(array[${list(emails)}]) e`)
  try {
    const call = (name: string, some: string[]) =>
      sql(`update public.customers set name = ${quoted(name)} where email in (${list(some)})`)
    await call(`Test ${mark} few`, emails.slice(0, 19))
    await call(`Test ${mark} others`, emails.slice(19))
    await openSearch(page)
    const hint = main(page).getByText(/may be more/i)
    await search(page, `${mark} few`)
    await expect(results(page).getByRole('row')).toHaveCount(20)
    await expect(hint).toHaveCount(0)
    await search(page, mark)
    await expect(results(page).getByRole('row')).toHaveCount(21)
    await expect(hint).toBeVisible()
    await expectAccessible(page)
  } finally {
    await sql(`delete from auth.users where email in (${list(emails)})`)
  }
})

test('the page gives no more than it needs: no admins, and nothing but the address and the name', async ({
  page,
}) => {
  const mark = unique()
  const [phone, company] = [`+1 555 ${String(Date.now()).slice(-7)}`, `Example ${unique()}`]
  const person = await customer({ name: `Test ${mark}`, phone, company })
  await sql(`update public.customers set news_consent_at = '2001-02-03T04:05:06Z',
    password_set_at = '2002-03-04T05:06:07Z' where id in (${idList([person.id])})`)
  const admin = await openSearch(page)
  await sql(
    `update public.customers set name = ${quoted(`Test ${mark} Admin`)} where id in (${idList([admin.id])})`,
  )
  const answers: string[] = []
  page.on('response', async (response) => {
    if (response.url().includes('/admin/customers')) answers.push(await response.text().catch(() => ''))
  })
  await search(page, mark)
  await expectFound(page, [person])
  await page.reload()
  await page.waitForLoadState('networkidle')
  const all = [...answers, await page.content()].join('\n')
  expect(all).not.toMatch(/2001-02-03|2002-03-04|news_consent|password_set/)
  for (const hidden of [`Test ${mark} Admin`, phone, company]) expect(all).not.toContain(hidden)
  // Nor are they found by what the page does not show.
  for (const text of [admin.email, phone, company]) {
    await search(page, text)
    await expectNobody(page)
  }
  await expect(main(page).getByLabel(/password/i)).toHaveCount(0)
})

test('only an admin can search, also with the address of a search that an admin made', async ({
  page,
  newVisitor,
}) => {
  const mark = unique()
  const person = await customer({ name: `Test ${mark}` })
  await openSearch(page)
  await search(page, mark)
  await expectFound(page, [person])
  const address = page.url()

  const visitor = await newVisitor()
  await visitor.goto(address)
  await expectAt(visitor, '/login', new URL(address).pathname + new URL(address).search)
  await expect(visitor.getByText(person.email)).toHaveCount(0)
  await bringSession(visitor.context(), (await signIn(await makePerson())).session)
  const answer = await visitor.goto(address)
  expect(answer?.status()).toBe(404)
  expect(await answer?.text()).not.toContain(person.email)
  await expect(heading(visitor)).toHaveText('Page not found')
})

test('staff send a customer the email for a new password, and never see its code', async ({
  page,
  newVisitor,
}) => {
  const person = await customer({ name: `Test ${unique()}` })
  await openSearch(page)
  await search(page, person.email)
  await press(rowOf(page, person), 'Send reset email')
  await expect(main(page)).toContainText(staffSent(person.email))
  const mail = await lastMail(person.email, 'reset')
  expect(await mailCount(person.email)).toBe(1)
  const html = await page.content()
  expect(html).not.toContain(codeIn(mail))
  for (const secret of new URL(linkIn(mail)).searchParams.values()) {
    if (secret.length > 20) expect(html).not.toContain(secret)
  }

  const customerPage = await newVisitor({ viewport: PHONE })
  await customerPage.goto(linkIn(mail))
  await press(main(customerPage), 'Continue')
  await expectAt(customerPage, '/reset-password', '/customer')
  await expect(field(main(customerPage), 'New Password')).toBeEditable()
})

test('staff change an address: the new one is confirmed first, the old one is told, and all devices are signed out', async ({
  page,
  newVisitor,
}) => {
  const [person, taken, address] = [
    await customer({ name: `Test ${unique()}` }),
    await makePerson(),
    newEmail(),
  ]
  const mine = idList([person.id])
  await addMicrosoft(person)
  const device = await newVisitor()
  await bringSession(device.context(), (await signIn(person)).session)
  const now = () =>
    sql(`select c.email, (select string_agg(i.provider, ',' order by i.provider) from auth.identities i where i.user_id = c.id)
      from public.customers c where c.id in (${mine})`)

  const admin = await openSearch(page)
  await search(page, person.email)
  const row = rowOf(page, person)
  await row
    .getByRole('link', { name: 'Change email', exact: true })
    .or(row.getByRole('button', { name: 'Change email', exact: true }))
    .click()
  const form = main(page).getByRole('form', { name: 'Change email', exact: true })
  const input = field(form, 'New email')
  // The form may be a page of its own.
  await expect(input).toBeEditable()
  await expectAccessible(page)
  for (const [wrong, sentence] of [
    ['not an address', 'Please enter an email address, like name@example.com.'],
    [taken.email, 'Another account has this address.'],
    [person.email, 'This is the address of the account already.'],
  ] as const) {
    await input.fill(wrong)
    await press(form, 'Send confirmation')
    await expectFault(input, sentence, { keeps: wrong })
  }
  await input.fill(address)
  await press(form, 'Send confirmation')
  await expect(main(page)).toContainText(staffSent(address))
  const mail = await lastMail(address)
  // Nothing has changed before the new mailbox is proven.
  expect(await now()).toEqual([`${person.email}|azure,email`])
  expect(await isSignedIn(device.context())).toBe(true)
  await runJobs()
  expect(await mailCount(person.email, 'email_changed')).toBe(0)

  const customerPage = await newVisitor()
  await customerPage.goto(linkIn(mail))
  // Whoever gets this email by mistake sees what the press would do.
  await expect(main(customerPage)).toContainText(address)
  await expect(main(customerPage)).toContainText('Only press if you asked us for this.')
  await expectAccessible(customerPage)
  await press(main(customerPage), 'Confirm')
  await expect.poll(now).toEqual([`${address}|email`])
  await expect.poll(() => isSignedIn(device.context())).toBe(false)
  await expect(main(customerPage).getByRole('button', { name: 'Confirm', exact: true })).toHaveCount(0)
  await expect(main(customerPage)).toContainText(address)
  await expectAccessible(customerPage)
  await runJobs()
  expect((await lastMail(person.email, 'email_changed')).subject).toBe(
    'The email address of your account was changed',
  )
  expect(
    await sql(`select count(*) from public.audit_log where actor in (${idList([admin.id])})
      and table_name = 'customers' and record_id = ${mine} and new_row -> 'changed' ? 'email'`),
  ).toEqual(['1'])
})
