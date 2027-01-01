import type { Page } from '@playwright/test'
import { bringSession, forgetSession, sessionIn } from './support/browser.ts'
import {
  addressField,
  askForEmail,
  ASKS,
  entry,
  expectOldLink,
  expectSent,
  expectSignedOut,
  expectStays,
  giveCode,
  header,
  HELP,
  isSignedIn,
  openAccountMenu,
  otherCode,
  pressLink,
  signInByEmail,
  signOut,
  TELLS,
  useUpEmails,
  whileDown,
} from './support/customer-pages.ts'
import { idList, sql } from './support/database.ts'
import { codeIn, lastMail, linkIn, mailCount, runJobs } from './support/mail.ts'
import {
  changeForm,
  confirmChange,
  expectAccessible,
  expectAt,
  expectFault,
  field,
  giveAppCode,
  givePassword,
  heading,
  main,
  PHONE,
  SAYS,
  STEP,
} from './support/pages.ts'
import { asServer, linkSession, makeAdmin, makePerson, newEmail, signIn } from './support/people.ts'
import { SITE_URL } from './support/stack.ts'
import { expect, test } from './support/test.ts'

// 006 T031: signing in with an email, and the account in the header (User Story 2; FR-004, FR-005, FR-007, FR-010,
// FR-013, FR-027, SC-001, SC-007, SC-008, US7 scenarios 1 and 2, and the edge cases).

test.use({ contextOptions: { reducedMotion: 'reduce' }, actionTimeout: 10_000 })
test.describe.configure({ timeout: 60_000 })

const button = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true })
const sendAgain = (page: Page) => button(page, 'Send again')
/** An hour passes for the code and the link that this person has. */
const ageCode = (email: string) =>
  sql(`update auth.users set recovery_sent_at = recovery_sent_at - interval '61 minutes',
      confirmation_sent_at = confirmation_sent_at - interval '61 minutes' where email = '${email}'`)

for (const scripts of [true, false]) {
  test.describe(`with scripts ${scripts ? 'on' : 'off'}`, () => {
    test.use({ javaScriptEnabled: scripts })
    const look = async (page: Page) => {
      if (scripts) await expectAccessible(page)
    }

    for (const known of [true, false]) {
      const who = known ? 'somebody with an account' : 'a new address'

      test(`scenarios 1, 2 and 5: the code signs in ${who}, back to the page before`, async ({
        page,
        context,
      }) => {
        const email = known ? (await makePerson()).email : newEmail()
        await page.goto(scripts ? '/contact' : '/login?next=/contact')
        // The header comes with its account only where scripts run; without them the footer has its link.
        if (scripts) await header(page).getByRole('link', { name: 'Sign In', exact: true }).click()
        await expectAt(page, '/login', '/contact')
        await expect(button(page, ASKS['/login'])).toBeVisible()
        await look(page)
        await askForEmail(page, email)
        await expect(page).toHaveURL((url) => url.pathname === '/login/code')
        await expectSent(page, email)
        await look(page)

        const code = field(main(page), 'Code')
        await expect(code).toHaveAttribute('autocomplete', 'one-time-code')
        await expect(code).toHaveAttribute('inputmode', 'numeric')
        const right = codeIn(await lastMail(email, 'sign_in'))
        await giveCode(page, otherCode(right))
        await expectFault(code, SAYS.wrongCode, { scripts })
        await expect(main(page)).toContainText(email)
        // FR-010: asking alone opens nothing.
        expect(await isSignedIn(context)).toBe(false)

        // As it is copied out of the email.
        await giveCode(page, `${right.slice(0, 4)} ${right.slice(4)} `)
        await expectAt(page, '/contact')
        expect(await isSignedIn(context)).toBe(true)
        await expectStays(context, false)
        expect((await sessionIn(context))?.user.email).toBe(email)
        expect(await sql(`select count(*) from public.customers where email = '${email}'`)).toEqual(['1'])
      })
    }

    test('scenario 3: the link signs in on another device, and only after a press', async ({
      page,
      context,
      newVisitor,
      request,
    }) => {
      const { email } = await makePerson()
      await page.goto('/login?next=/contact')
      await askForEmail(page, email)
      await expectSent(page, email)
      const link = linkIn(await lastMail(email, 'sign_in'))
      expect(new URL(link).origin).toBe(SITE_URL)
      // Programs that look into every email open the link, more than once.
      for (let visit = 0; visit < 3; visit++) expect((await request.get(link)).status()).toBe(200)
      await request.head(link)

      const other = await newVisitor({ javaScriptEnabled: scripts, viewport: PHONE })
      await other.goto(link)
      await expect(other).toHaveURL(`${SITE_URL}/auth/confirm`)
      expect(await isSignedIn(other.context())).toBe(false)
      await expect(heading(other)).toBeVisible()
      await look(other)
      await pressLink(other, link)
      await expectAt(other, '/contact')
      expect(await isSignedIn(other.context())).toBe(true)
      await expectStays(other.context(), false)
      // Not where it was asked for.
      expect(await isSignedIn(context)).toBe(false)
    })

    test('scenario 4: a used link says so and sends a new one with one press, on any device', async ({
      page,
      newVisitor,
    }) => {
      const { email } = await makePerson()
      await page.goto('/login')
      await askForEmail(page, email)
      await expectSent(page, email)
      const link = linkIn(await lastMail(email, 'sign_in'))
      await pressLink(page, link)
      await expectAt(page, '/customer')

      const other = await newVisitor({ javaScriptEnabled: scripts })
      await expectOldLink(other, link)
      await look(other)
      await button(other, 'Send a new one').click()
      await expectSent(other, email)
      await expect.poll(() => mailCount(email, 'sign_in')).toBe(2)
      await giveCode(other, codeIn(await lastMail(email, 'sign_in')))
      await expectAt(other, '/customer')
      expect(await isSignedIn(other.context())).toBe(true)
    })

    test('scenario 7: five wrong codes pause typing for this visitor, and the email stays good', async ({
      page,
      context,
      newVisitor,
    }) => {
      const { email } = await makePerson()
      await page.goto('/login')
      await askForEmail(page, email)
      await expectSent(page, email)
      const mail = await lastMail(email, 'sign_in')
      const code = codeIn(mail)
      for (let tries = 1; tries <= 5; tries++) {
        await giveCode(page, otherCode(code))
        await expectFault(field(main(page), 'Code'), SAYS.wrongCode, { scripts })
      }
      await giveCode(page, code)
      await expectFault(field(main(page), 'Code'), SAYS.paused, { scripts })
      expect(await isSignedIn(context)).toBe(false)

      if (scripts) {
        // The same step of the same person, from another network.
        const other = await newVisitor()
        await other.context().addCookies(await context.cookies())
        await other.goto('/login/code')
        await giveCode(other, code)
        await expectAt(other, '/customer')
      } else {
        await pressLink(page, linkIn(mail))
        await expectAt(page, '/customer')
      }
    })

    test('"Stay signed in" is a choice with the code and with the link', async ({
      page,
      context,
      newVisitor,
    }) => {
      const { email } = await makePerson()
      const stay = (place: Page) => main(place).getByRole('checkbox', { name: 'Stay signed in', exact: true })
      await page.goto('/login')
      await askForEmail(page, email)
      await expectSent(page, email)
      await expect(stay(page)).not.toBeChecked()
      await stay(page).check()
      await giveCode(page, codeIn(await lastMail(email, 'sign_in')))
      await expectAt(page, '/customer')
      await expectStays(context, true)

      const other = await newVisitor({ javaScriptEnabled: scripts })
      await other.goto('/login')
      await askForEmail(other, email)
      // The page with the code must be there first, or its loading ends the opening of the link.
      await expectSent(other, email)
      await expect.poll(() => mailCount(email, 'sign_in')).toBe(2)
      await other.goto(linkIn(await lastMail(email, 'sign_in')))
      await expect(stay(other)).not.toBeChecked()
      await stay(other).check()
      await button(other, 'Sign In').click()
      await expectAt(other, '/customer')
      await expectStays(other.context(), true)
    })

    test('emails used up for today: the page says so, for every address, and keeps the other ways', async ({
      page,
      context,
    }) => {
      const person = await makePerson()
      await page.goto('/login')
      await useUpEmails()
      for (const email of [person.email, newEmail()]) {
        await askForEmail(page, email)
        await expect(main(page)).toContainText(TELLS.usedUp)
        await expect(addressField(page, ASKS['/login'])).toHaveValue(email)
        expect(await mailCount(email)).toBe(0)
      }
      await look(page)
      await givePassword(page, person)
      await expectAt(page, '/customer')
      expect(await isSignedIn(context)).toBe(true)
    })

    test('the service is down: the page says so and whom to ask, and public pages work', async ({
      page,
      newVisitor,
    }) => {
      const email = newEmail()
      await page.goto('/login')
      await whileDown(async () => {
        await askForEmail(page, email)
        const visitor = await newVisitor({ javaScriptEnabled: scripts })
        expect((await visitor.goto('/contact'))?.status()).toBe(200)
        await expect(main(page)).toContainText(TELLS.down, { timeout: 15_000 })
      })
      await expect(main(page)).toContainText(HELP)
      await expect(addressField(page, ASKS['/login'])).toHaveValue(email)
    })

    test('a browser that takes no cookies is told that signing in needs them', async ({ newVisitor }) => {
      const page = await newVisitor({ javaScriptEnabled: scripts })
      await refuseCookies(page)
      const person = await makePerson()
      await page.goto('/login')
      await askForEmail(page, person.email)
      await expect(main(page)).toContainText(TELLS.noCookies)
      await page.goto('/login')
      await givePassword(page, person)
      await expect(main(page)).toContainText(TELLS.noCookies)
    })
  })
}

/**
 * Blocks cookies as a browser does that is told to: none is sent or kept, and a page that asks hears "no". The
 * requests are made here, because Playwright's own would keep the cookies of each answer.
 */
async function refuseCookies(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'cookieEnabled', { get: () => false })
    Object.defineProperty(Document.prototype, 'cookie', { get: () => '', set: () => {} })
  })
  await page.context().route('**/*', async (route) => {
    const request = route.request()
    const asked = Object.entries(await request.allHeaders())
    const body = request.postDataBuffer()
    const answer = await fetch(request.url(), {
      method: request.method(),
      headers: asked.filter(([name]) => name !== 'cookie' && !name.startsWith(':')),
      ...(body ? { body: new Uint8Array(body) } : {}),
      redirect: 'manual',
    })
    // The body arrives unpacked.
    const dropped = ['set-cookie', 'content-encoding', 'content-length', 'transfer-encoding']
    await route.fulfill({
      status: answer.status,
      headers: Object.fromEntries([...answer.headers].filter(([name]) => !dropped.includes(name))),
      body: Buffer.from(await answer.arrayBuffer()),
    })
  })
}

// Signing out. Without scripts the account page does it (T038), because the header's menu comes by script.
test('scenario 6: signing out is for this device only, and going back shows nothing', async ({
  page,
  context,
  newVisitor,
}) => {
  const person = await makePerson()
  const other = await newVisitor()
  await bringSession(other.context(), (await signIn(person)).session)
  await bringSession(context, (await signIn(person)).session)
  await page.goto('/customer')
  await expectAt(page, '/customer')
  const held = await sessionIn(context)

  await signOut(page)
  await expect(header(page).getByRole('link', { name: 'Sign In', exact: true })).toBeVisible()
  expect(await isSignedIn(context)).toBe(false)
  expect(await isSignedIn(other.context())).toBe(true)
  // Ended at the service as well, so a copy of the cookies is worth nothing.
  const renewed = await asServer().auth.refreshSession({ refresh_token: held?.refresh_token ?? '' })
  expect(renewed.data.session).toBeNull()

  await page.goBack()
  await expectAt(page, '/login', '/customer')
  await expect(page.getByText(person.email)).toHaveCount(0)
})

// What the minutes change -----------------------------------------------------------------------------

test('"Send again" comes after 60 seconds, and its code ends the one before', async ({ page }) => {
  // With an account: for a new address the service keeps the first code good beside the second.
  const { email } = await makePerson()
  await page.clock.install()
  await page.goto('/login')
  await askForEmail(page, email)
  await expectSent(page, email)
  const first = codeIn(await lastMail(email, 'sign_in'))
  const ready = sendAgain(page).and(page.locator('button:enabled:not([aria-disabled="true"])'))
  await page.clock.fastForward(50_000)
  await expect(ready).toHaveCount(0)
  await page.clock.fastForward(15_000)
  await expect(ready).toBeVisible()
  await expect(main(page)).toContainText(HELP)
  await expectAccessible(page)

  // The clock of the page goes back to the true time, which the server has: the 60 seconds may be counted from it.
  const sendOnce = async () => {
    await ready.click()
    await page.clock.setSystemTime(new Date())
  }
  await sendOnce()
  await expect.poll(() => mailCount(email, 'sign_in')).toBe(2)
  await expectSent(page, email)
  // It begins again, so nobody presses it over and over.
  await expect(ready).toHaveCount(0)
  const second = codeIn(await lastMail(email, 'sign_in'))
  await giveCode(page, first)
  await expectFault(field(main(page), 'Code'), SAYS.wrongCode)

  // A third one, asked for somewhere else: with the robot check, three an hour go out (T037).
  await sql(`insert into public.sign_in_events (kind, result, address_hash, ip, email_kind)
    select kind, result, address_hash, ip, email_kind from public.sign_in_events
      where kind = 'email_request' order by id desc limit 1`)
  // The limit of an hour is reached: the screen is the same, and the code they have stays good.
  await page.clock.fastForward(65_000)
  await sendOnce()
  await expectSent(page, email)
  await expect(ready).toHaveCount(0)
  await giveCode(page, second)
  await expectAt(page, '/customer')
  expect(await mailCount(email, 'sign_in')).toBe(2)
})

test('"Send again" and "Use another address" work with scripts off', async ({ newVisitor }) => {
  const page = await newVisitor({ javaScriptEnabled: false })
  const [wrong, email] = [newEmail(), newEmail()]
  await page.goto('/login?next=/contact')
  await askForEmail(page, wrong)
  await expectSent(page, wrong)
  const another = main(page)
    .getByRole('link', { name: 'Use another address', exact: true })
    .or(button(page, 'Use another address'))
  await another.click()
  await expectAt(page, '/login', '/contact')
  await askForEmail(page, email)
  await expectSent(page, email)
  await expect(main(page)).not.toContainText(wrong)
  await expect(main(page)).toContainText(HELP)
  await expect.poll(() => mailCount(email, 'sign_in')).toBe(1)
  await sendAgain(page).click()
  await expect.poll(() => mailCount(email, 'sign_in')).toBe(2)
  await expectSent(page, email)
  await giveCode(page, codeIn(await lastMail(email, 'sign_in')))
  await expectAt(page, '/contact')
})

test('a code and a link are over after an hour, and the address stays', async ({ page, newVisitor }) => {
  const { email } = await makePerson()
  await page.goto('/login')
  await askForEmail(page, email)
  await expectSent(page, email)
  const mail = await lastMail(email, 'sign_in')
  await ageCode(email)
  await giveCode(page, codeIn(mail))
  await expectFault(field(main(page), 'Code'), SAYS.wrongCode)
  await expect(main(page)).toContainText(email)
  await expectOldLink(await newVisitor(), linkIn(mail))
})

test('a damaged link says that it does not work, and leads on', async ({ page }) => {
  for (const query of ['?token=damaged&kind=sign_in', '?token=', '']) {
    await expectOldLink(page, `/auth/confirm${query}`)
    await expect(
      button(page, 'Send a new one').or(main(page).getByRole('link', { name: 'Sign In', exact: true })),
    ).toBeVisible()
  }
})

test('an address of another website in a link is not followed', async ({ page }) => {
  const { email } = await makePerson()
  await page.goto('/login?next=//elsewhere.invalid/contact')
  await askForEmail(page, email)
  await expectSent(page, email)
  const link = new URL(linkIn(await lastMail(email, 'sign_in')))
  expect(link.searchParams.get('next')).toBe('/customer')
  link.searchParams.set('next', 'https://elsewhere.invalid/customer')
  await pressLink(page, link.href)
  await expect(page).toHaveURL(`${SITE_URL}/customer`)
})

test('FR-010: no protected page opens before the address is confirmed', async ({ page, context }) => {
  const person = await makePerson({ confirmed: false })
  await page.goto('/login?next=/customer')
  await givePassword(page, person)
  await expectFault(field(main(page), 'Password'), SAYS.wrongPassword)
  await askForEmail(page, person.email)
  await expectSent(page, person.email)
  await expectSignedOut(page)
  // The page after asking is nobody's without having asked.
  await context.clearCookies()
  await page.goto('/login/code')
  await expectAt(page, '/login')
})

test('a double press asks for one email', async ({ page }) => {
  const email = newEmail()
  await page.goto('/login')
  await addressField(page, ASKS['/login']).fill(email)
  await button(page, ASKS['/login']).dblclick()
  await expectSent(page, email)
  await lastMail(email, 'sign_in')
  expect(
    await sql(`select count(*) from public.sign_in_events where kind = 'email_request'
      and address_hash = (select address_hash from public.sign_in_events
        where kind = 'email_request' order by id desc limit 1)`),
  ).toEqual(['1'])
})

test('a wrong address is refused beside the field and stays typed', async ({ page }) => {
  await page.goto('/login')
  await askForEmail(page, 'not an address')
  const input = addressField(page, ASKS['/login'])
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toHaveAccessibleDescription(/email address/)
  await expect(input).toHaveValue('not an address')
  await expect(input).toBeFocused()
  await expectAt(page, '/login')
})

test('US7 scenario 2: a new account gets one welcome email, and no later sign-in another', async ({
  page,
  context,
}) => {
  const email = newEmail()
  await page.goto('/login')
  await signInByEmail(page, email)
  await expectAt(page, '/customer')
  await runJobs()
  expect((await lastMail(email, 'welcome')).subject).toBe('Your account is ready')

  await context.clearCookies()
  await page.goto('/login')
  await signInByEmail(page, email)
  await expectAt(page, '/customer')
  await runJobs()
  // The job that came with the second sign-in was run, so a second welcome would be here too.
  await lastMail(email, 'new_device')
  expect(await mailCount(email, 'welcome')).toBe(1)
})

// The header (US7 scenario 1) -------------------------------------------------------------------------

test('the header offers signing in and an account, also on a phone, and the footer leads to the account', async ({
  page,
}) => {
  await page.goto('/contact')
  const offers = async (place: ReturnType<typeof header>) => {
    for (const [name, path] of [
      ['Sign In', '/login'],
      ['Get Started', '/signup'],
    ] as const) {
      const link = place.getByRole('link', { name, exact: true })
      await expect(link).toBeVisible()
      await expect(link).toHaveAttribute('href', new RegExp(`^${path}(\\?next=%2Fcontact)?$`))
    }
  }
  await offers(header(page))
  await expect(
    page.getByRole('contentinfo').getByRole('link', { name: 'My account', exact: true }),
  ).toHaveAttribute('href', '/customer')

  await page.setViewportSize(PHONE)
  await header(page).getByRole('button', { name: 'Menu', exact: true }).click()
  await offers(page.getByRole('dialog'))
})

test('signed in, the header has a menu that says who it is; "Admin" is for admins', async ({
  page,
  context,
  newVisitor,
}) => {
  const person = await makePerson()
  await bringSession(context, await linkSession(person))
  // Also on the page for addresses that do not exist, which brings the frame itself.
  for (const path of ['/contact', '/nowhere']) {
    await page.goto(path)
    await expect(header(page).getByRole('link', { name: 'Sign In', exact: true })).toHaveCount(0)
    const menu = await openAccountMenu(page)
    // A stranger can send a link to an account of their own.
    await expect(menu.getByText(person.email).first()).toBeVisible()
    await expect(entry(menu, 'My account')).toBeVisible()
    await expect(entry(menu, 'Sign out')).toBeVisible()
    await expect(entry(menu, 'Admin')).toHaveCount(0)
  }
  await expectAccessible(page)
  await page.goto('/contact')
  await entry(await openAccountMenu(page), 'My account').click()
  await expectAt(page, '/customer')

  const admin = await makeAdmin()
  const office = await newVisitor()
  await bringSession(office.context(), admin.session)
  await office.goto('/contact')
  await entry(await openAccountMenu(office), 'Admin').click()
  await expectAt(office, '/admin')
})

test('with scripts off the footer leads to the account, by way of signing in', async ({ newVisitor }) => {
  const page = await newVisitor({ javaScriptEnabled: false })
  await page.goto('/contact')
  await page.getByRole('contentinfo').getByRole('link', { name: 'My account', exact: true }).click()
  await expectAt(page, '/login', '/customer')
})

// A session that ends while somebody types (edge case, research R14) --------------------------------------

test('what was typed when the session ended is there again after signing in, without the code', async ({
  page,
  context,
}) => {
  const [admin, person] = await Promise.all([makeAdmin(), makePerson()])
  const [app, other] = admin.apps
  const form = changeForm(page, 'Add an admin')
  const kept = () => page.evaluate(() => JSON.stringify(Object.entries(sessionStorage)))
  await bringSession(context, admin.session)
  await page.goto('/admin/team')
  await field(form, 'Email').fill(person.email)
  await forgetSession(context)
  const lost = await app.code()
  await confirmChange(form, lost, 'Add admin')

  await expectAt(page, '/login', '/admin/team')
  const keeps = await kept()
  expect(keeps).toContain(person.email)
  expect(keeps).not.toContain(lost)
  await givePassword(page, admin)
  await expect(heading(page)).toHaveText(STEP.appCode)
  await giveAppCode(page, await app.code())
  await expectAt(page, '/admin/team')
  await expect(field(form, 'Email')).toHaveValue(person.email)
  await expect(field(form, 'App code')).toHaveValue('')
  expect(
    await sql(`select count(*) from public.admin_users where user_id in (${idList([person.id])})`),
  ).toEqual(['0'])

  // Sent in the end, it is kept no longer.
  await confirmChange(form, await other.code(), 'Add admin')
  await expect(main(page)).toContainText('valid for one hour')
  await page.goto('/admin/team')
  await expect(field(form, 'Email')).toHaveValue('')
  expect(await kept()).not.toContain(person.email)
})
