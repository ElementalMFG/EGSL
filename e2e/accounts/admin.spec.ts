import type { Page } from '@playwright/test'
import type { Session } from '@supabase/supabase-js'
import { codeApp, wrongCode } from './support/apps.ts'
import { bringSession, forgetSession, sessionIn } from './support/browser.ts'
import { idList, sql } from './support/database.ts'
import { lastMail, runJobs } from './support/mail.ts'
import {
  addAdmin,
  adminAddresses,
  beginApp,
  confirmApp,
  DESKTOP,
  expectAccessible,
  expectAt,
  expectFault,
  field,
  giveAppCode,
  givePassword,
  giveSetupCode,
  heading,
  PHONE,
  SAYS,
  says,
  signInAsAdmin,
  STEP,
  twoDevices,
} from './support/pages.ts'
import {
  ageSessions,
  asServer,
  asStranger,
  enrollApp,
  grantAdmin,
  linkSession,
  makeAdmin,
  makePerson,
  signIn,
  withToken,
} from './support/people.ts'
import { SITE_URL } from './support/stack.ts'
import { expect, test } from './support/test.ts'

// 006 T024: the operator gets into the admin area and nobody else does, on our pages and past them (User Story
// 1; FR-001 to FR-006, FR-022, SC-001, SC-002, SC-007, SC-009).

test.use({ contextOptions: { reducedMotion: 'reduce' }, actionTimeout: 10_000 })
// A whole set-up is many steps, and this computer may be busy.
test.describe.configure({ timeout: 60_000 })

const main = (page: Page) => page.getByRole('main')

test.describe('scenario 1: password and app code', () => {
  test('lead an admin to the start page, and every page on the way is accessible', async ({ page }) => {
    const admin = await makeAdmin()
    await page.goto('/login')
    await expectAccessible(page)
    await givePassword(page, admin)
    await expect(heading(page)).toHaveText(STEP.appCode)
    await expectAccessible(page)
    await giveAppCode(page, await admin.apps[0].code())

    await expectAt(page, '/admin')
    await expect(heading(page)).toHaveText('Dashboard')
    await expectAccessible(page)
    const nav = page.getByRole('navigation', { name: 'Admin', exact: true })
    await expect(nav.locator('[aria-current="page"]')).toHaveText('Dashboard')
    await main(page).getByRole('link', { name: 'Team' }).first().click()
    await expectAt(page, '/admin/team')
  })

  test('lead to the admin page that was asked for, where the menu shows its entry', async ({ page }) => {
    const admin = await makeAdmin()
    await signInAsAdmin(page, admin, admin.apps[1], '/admin/team')
    await expect(heading(page)).toHaveText('Team')
    const nav = page.getByRole('navigation', { name: 'Admin', exact: true })
    await expect(nav.locator('[aria-current="page"]')).toHaveText('Team')
    await expectAccessible(page)

    // Signed in already: straight on.
    await page.goto('/login?next=/admin/team')
    await expectAt(page, '/admin/team')
  })

  test('work with scripts off, on a phone', async ({ newVisitor }) => {
    const admin = await makeAdmin()
    const page = await newVisitor({ javaScriptEnabled: false, viewport: PHONE })
    await page.goto('/admin/team')
    await expectAt(page, '/login', '/admin/team')
    await givePassword(page, { ...admin, password: 'not the password' })
    await expect(field(main(page), 'Password')).toHaveAccessibleDescription(says(SAYS.wrongPassword))
    await givePassword(page, admin)
    await giveAppCode(page, wrongCode(...admin.apps))
    await expectFault(field(main(page), 'App code'), SAYS.wrongCode, { scripts: false })
    await giveAppCode(page, await admin.apps[0].code())
    await expectAt(page, '/admin/team')
    await expect(heading(page)).toHaveText('Team')
  })
})

test.describe('scenario 2: the first sign-in of a new admin', () => {
  for (const scripts of [true, false]) {
    test(`is the set-up code and two apps, with scripts ${scripts ? 'on' : 'off'}`, async ({
      newVisitor,
    }) => {
      const person = await makePerson()
      const code = await grantAdmin(person)
      const page = await newVisitor({ javaScriptEnabled: scripts, viewport: DESKTOP })
      const look = async () => {
        if (scripts) await expectAccessible(page)
      }
      /** Nothing else of the admin area is open yet. */
      const expectNothingElse = async (step: string) => {
        for (const { path } of adminAddresses()) {
          await page.goto(path)
          await expectAt(page, '/login/admin', path)
          await expect(heading(page)).toHaveText(step)
        }
        await page.goto('/login/admin?next=/admin/team')
      }

      await page.goto('/login?next=/admin/team')
      await givePassword(page, person)
      await expect(heading(page)).toHaveText(STEP.setupCode)
      await expectNothingElse(STEP.setupCode)
      await giveSetupCode(page, 'ACDE FGHJ KMNP')
      await expectFault(field(main(page), 'Set-up code'), SAYS.wrongCode, { scripts })
      await look()
      // As somebody writes it down who hears it on the phone.
      await giveSetupCode(page, code.toLowerCase().replace(/(.{4})(?=.)/g, '$1-'))

      await expect(heading(page)).toHaveText(STEP.firstApp)
      const first = codeApp(await beginApp(page, 'Work phone'))
      await confirmApp(page, wrongCode(first))
      await expectFault(field(main(page), 'Code from the new app'), SAYS.wrongCode, { scripts })
      await confirmApp(page, await first.code())

      await expect(heading(page)).toHaveText(STEP.secondApp)
      await expectNothingElse(STEP.secondApp)
      const second = codeApp(await beginApp(page, 'Old tablet'))
      expect(second.secret).not.toBe(first.secret)
      await look()
      await twoDevices(page).check()
      await confirmApp(page, await second.code())

      await expectAt(page, '/admin/team')
      await expect(heading(page)).toHaveText('Team')
      expect(
        await sql(
          `select name from public.admin_apps where user_id in (${idList([person.id])}) order by added_at`,
        ),
      ).toEqual(['Work phone', 'Old tablet'])
    })
  }

  test('is not finished before the admin says that the apps are on two devices', async ({ page }) => {
    const person = await makePerson()
    const code = await grantAdmin(person)
    await page.goto('/login')
    await givePassword(page, person)
    await giveSetupCode(page, code)
    await expect(heading(page)).toHaveText(STEP.firstApp)
    await confirmApp(page, await codeApp(await beginApp(page, 'Work phone')).code())
    await expect(heading(page)).toHaveText(STEP.secondApp)
    const second = await codeApp(await beginApp(page, 'Old tablet')).code()
    await confirmApp(page, second)
    await expect(twoDevices(page)).not.toBeChecked()
    await expect(heading(page)).toHaveText(STEP.secondApp)
    await twoDevices(page).check()
    await confirmApp(page, second)
    await expectAt(page, '/admin')
  })
})

test('scenario 3: after an email link, an admin still gives the password and the code', async ({
  page,
  context,
}) => {
  const admin = await makeAdmin()
  await bringSession(context, await linkSession(admin))
  await page.goto('/admin/team')
  await expectAt(page, '/login/admin', '/admin/team')
  await expect(heading(page)).toHaveText(STEP.password)
  await expectAccessible(page)

  await field(main(page), 'Password').fill('not the password')
  await main(page).getByRole('button', { name: 'Continue', exact: true }).click()
  await expectFault(field(main(page), 'Password'), SAYS.wrongPassword)
  await field(main(page), 'Password').fill(admin.password)
  await main(page).getByRole('button', { name: 'Continue', exact: true }).click()
  await giveAppCode(page, await admin.apps[0].code())
  await expectAt(page, '/admin/team')
})

test('scenario 4: who was not signed in gets the page they wanted, if they are an admin', async ({
  page,
  newVisitor,
}) => {
  await page.goto('/admin/team')
  await expectAt(page, '/login', '/admin/team')
  await expect(heading(page)).toHaveText('Sign In')

  const customer = await makePerson()
  await givePassword(page, customer)
  await expectAt(page, '/admin/team')
  await expect(heading(page)).toHaveText('Page not found')
  await expect(page.getByText(customer.email)).toHaveCount(0)
  // The step for admins is not for customers either.
  await page.goto('/login/admin')
  await expect(field(main(page), 'App code')).toHaveCount(0)
  await expect(field(main(page), 'Set-up code')).toHaveCount(0)

  const admin = await makeAdmin()
  await signInAsAdmin(await newVisitor(), admin, admin.apps[0], '/admin/team')
})

test('SC-002: nobody but an admin gets anything, on any address and by direct calls', async ({
  page,
  newVisitor,
}) => {
  const addresses = adminAddresses()
  const [keeper, admin, late, idle, removed] = await Promise.all([
    makeAdmin(),
    makeAdmin(),
    makeAdmin(),
    makeAdmin(),
    makeAdmin(),
  ])
  const nobody = (await page.request.get('/nowhere')).status()
  expect(nobody).toBe(404)

  const tables = ['admin_users', 'admin_apps', 'audit_log', 'jobs'] as const
  const reads = async (token: string | null) => {
    const client = token ? withToken(token) : asStranger()
    const rows = await Promise.all(tables.map((table) => client.from(table).select('*').limit(1)))
    return tables.filter((_, index) => (rows[index]?.data ?? []).length > 0)
  }
  /** Changing the list needs the fresh code as well, so an admin is refused too, but with other words. */
  const refusal = async (token: string | null) => {
    const client = token ? withToken(token) : asStranger()
    return (await client.rpc('grant_admin', { user_email: keeper.email })).error
  }
  const answer = async (visitor: Page, path: string) => {
    const response = await visitor.request.get(path, { maxRedirects: 0 })
    const { location } = response.headers()
    return {
      status: response.status(),
      to: location ? new URL(location, SITE_URL) : null,
      body: await response.text(),
    }
  }

  await test.step('an admin gets everything that is refused below', async () => {
    await bringSession(page.context(), keeper.session)
    for (const { path, opens } of addresses) {
      if (opens) expect((await answer(page, path)).status, path).toBe(200)
    }
    const token = keeper.session.access_token
    expect((await withToken(token).rpc('is_admin')).data).toBe(true)
    expect(await reads(token)).toEqual(tables)
    expect((await refusal(token))?.message).toContain('a fresh app code is needed')
  })

  const customer = await signIn(await makePerson())
  // The password and a right code, but by a direct call and not through our form.
  const { client: pastUs } = await signIn(admin)
  const coded = await pastUs.auth.mfa.challengeAndVerify({
    factorId: admin.apps[0].id,
    code: await admin.apps[0].code(),
  })
  if (coded.error) throw coded.error
  const direct = (await pastUs.auth.getSession()).data.session
  const withoutCode = await signIn(admin)
  await ageSessions(late, 'started_at', '12 hours 1 minute')
  await ageSessions(idle, 'last_used_at', '2 hours 1 minute')

  const people: [who: string, session: Session | null, leadsTo: '/login' | '/login/admin' | 'hidden'][] = [
    ['a stranger', null, '/login'],
    ['a customer', customer.session, 'hidden'],
    ['an admin without the code', withoutCode.session, '/login/admin'],
    ['an admin with a code given past our pages', direct, '/login/admin'],
    ['an admin after 12 hours', late.session, '/login/admin'],
    ['an admin after 2 hours without use', idle.session, '/login/admin'],
    ['a removed admin', removed.session, '/login'],
  ]
  for (const [who, session, leadsTo] of people) {
    await test.step(who, async () => {
      const visitor = await newVisitor()
      if (session) await bringSession(visitor.context(), session)
      if (session === removed.session) {
        const gone = await asServer().rpc('revoke_admin', { p_user: removed.id })
        expect(gone.error).toBeNull()
      }
      for (const { path } of [...addresses, { path: '/admin/nowhere' }]) {
        const { status, to, body } = await answer(visitor, path)
        for (const { email } of [keeper, admin]) expect(body, `${who} at ${path}`).not.toContain(email)
        if (leadsTo === 'hidden') {
          expect(status, `${who} at ${path}`).toBe(nobody)
          expect(body).toContain('Page not found')
        } else {
          expect(status, `${who} at ${path}`).toBe(307)
          expect(to?.origin).toBe(SITE_URL)
          expect(to?.pathname, `${who} at ${path}`).toBe(leadsTo)
          expect(to?.searchParams.get('next')).toBe(path)
        }
      }

      const token = session?.access_token ?? null
      const asked = await (token ? withToken(token) : asStranger()).rpc('is_admin')
      expect(asked.data === true, 'is_admin()').toBe(false)
      expect(await reads(token), 'tables that answer').toEqual([])
      const refused = await refusal(token)
      expect(refused?.code).toBe('42501')
      expect(refused?.message).not.toContain('a fresh app code is needed')
    })
  }
})

test.describe('scenario 5: the time is over', () => {
  for (const [limit, column, by] of [
    ['12 hours', 'started_at', '12 hours 1 minute'],
    ['2 hours without use', 'last_used_at', '2 hours 1 minute'],
  ] as const) {
    test(`after ${limit} an admin signs in again and is back on the page`, async ({ page, context }) => {
      const admin = await makeAdmin()
      const person = await makePerson()
      await bringSession(context, admin.session)
      await page.goto('/admin/team')
      await expect(heading(page)).toHaveText('Team')

      await ageSessions(admin, column, by)
      await addAdmin(page, person.email, await admin.apps[0].code())
      await expectAt(page, '/login/admin', '/admin/team')
      await expect(heading(page)).toHaveText(STEP.password)
      await expect(page.getByText(person.email)).toHaveCount(0)
      const { data } = await asServer().from('admin_users').select('user_id').eq('user_id', person.id)
      expect(data).toEqual([])

      await field(main(page), 'Password').fill(admin.password)
      await main(page).getByRole('button', { name: 'Continue', exact: true }).click()
      await giveAppCode(page, await admin.apps[1].code())
      await expectAt(page, '/admin/team')
      await expect(heading(page)).toHaveText('Team')
    })
  }
})

test('scenario 6: wrong and used codes are refused, five pause the visitor, and every admin hears of it', async ({
  page,
  address,
  newVisitor,
}) => {
  const [admin, other] = await Promise.all([makeAdmin(), makeAdmin()])
  await page.goto('/login')
  await givePassword(page, admin)
  const used = await admin.apps[0].code()
  await giveAppCode(page, used)
  await expectAt(page, '/admin')

  // The same network, but a browser without the admin's mark.
  const thief = await newVisitor({ address })
  await thief.goto('/login')
  await givePassword(thief, admin)
  const code = field(main(thief), 'App code')
  await giveAppCode(thief, used)
  await expectFault(code, SAYS.usedCode)
  for (let tries = 2; tries <= 5; tries++) {
    await giveAppCode(thief, wrongCode(...admin.apps))
    await expectFault(code, SAYS.wrongCode)
  }
  await giveAppCode(thief, await admin.apps[1].code())
  await expectFault(code, SAYS.paused)
  await thief.goto('/admin')
  await expectAt(thief, '/login/admin', '/admin')

  // Neither the marked browser beside it nor another visitor is paused.
  await forgetSession(page.context())
  await signInAsAdmin(page, admin, admin.apps[0])
  await signInAsAdmin(await newVisitor(), admin, admin.apps[1])

  await runJobs()
  for (const { email } of [admin, other]) {
    expect((await lastMail(email, 'pause_notice')).text).toContain('Entering codes was paused')
  }
  // FR-016: the Team page lists it.
  await page.goto('/admin/team')
  const events = page
    .getByRole('table', { name: 'New devices and pauses', exact: true })
    .getByRole('row')
    .filter({ hasText: admin.email })
  await expect(events.filter({ hasText: 'Paused' }).first()).toBeVisible()
  await expect(events.filter({ hasText: 'New device' }).first()).toBeVisible()
})

test.describe('scenario 7: the password or the mailbox alone', () => {
  test('of an admin without apps open nothing, neither on our pages nor by direct calls', async ({
    page,
    context,
    newVisitor,
  }) => {
    const admin = await makePerson()
    const setupCode = await grantAdmin(admin)
    await page.goto('/login?next=/admin')
    await givePassword(page, admin)
    await expect(heading(page)).toHaveText(STEP.setupCode)

    // The thief takes the session out of the browser and adds an app of their own with the public key.
    const session = await sessionIn(context)
    if (!session) throw new Error('The browser holds no session')
    const thief = asStranger()
    expect((await thief.auth.setSession(session)).error).toBeNull()
    await enrollApp(thief)
    const stolen = (await thief.auth.getSession()).data.session
    if (!stolen) throw new Error('The thief has no session')
    const database = withToken(stolen.access_token)
    expect((await asServer().auth.getClaims(stolen.access_token)).data?.claims.aal).toBe('aal2')
    expect((await database.rpc('is_admin')).data).toBe(false)
    expect((await database.rpc('my_access')).data).toBe('admin_setup_code')
    expect((await database.from('admin_users').select()).data ?? []).toEqual([])
    await forgetSession(context)
    await bringSession(context, stolen)
    await page.goto('/admin')
    await expectAt(page, '/login/admin', '/admin')
    await expect(heading(page)).toHaveText(STEP.setupCode)

    // The admin gives the code: everything the thief made is gone.
    const own = await newVisitor()
    await own.goto('/login?next=/admin')
    await givePassword(own, admin)
    await giveSetupCode(own, setupCode)
    await expect(heading(own)).toHaveText(STEP.firstApp)
    expect(
      await sql(`select count(*) from auth.mfa_factors where user_id in (${idList([admin.id])})`),
    ).toEqual(['0'])
    await page.goto('/admin')
    await expectAt(page, '/login', '/admin')
  })

  test('open nothing either after a reset, or with a password set from the mailbox', async ({ page }) => {
    const admin = await makeAdmin()
    const reset = await asServer().rpc('reset_admin_apps', { p_user: admin.id })
    expect(reset.error).toBeNull()

    const mailbox = asStranger()
    expect((await mailbox.auth.setSession(await linkSession(admin))).error).toBeNull()
    const password = `${admin.password}-stolen`
    expect((await mailbox.auth.updateUser({ password })).error).toBeNull()
    await enrollApp(mailbox)
    const token = (await mailbox.auth.getSession()).data.session?.access_token ?? ''
    expect((await withToken(token).rpc('is_admin')).data).toBe(false)
    expect((await withToken(token).rpc('my_access')).data).toBe('admin_password')

    await page.goto('/admin')
    await givePassword(page, { ...admin, password })
    await expectAt(page, '/login/admin', '/admin')
    await expect(heading(page)).toHaveText(STEP.setupCode)
  })

  test('of a finished admin add no app by a direct call', async () => {
    const admin = await makeAdmin()
    const thief = asStranger()
    expect((await thief.auth.setSession((await signIn(admin)).session)).error).toBeNull()
    await expect(enrollApp(thief)).rejects.toMatchObject({ code: 'insufficient_aal' })
  })
})

test('the sign-in page offers the other ways, and returns a customer to this site only', async ({
  page,
  context,
  newVisitor,
}) => {
  const customer = await makePerson()
  await page.goto('/login?next=/contact')
  await expect(heading(page)).toHaveText('Sign In')
  await expect(field(main(page), 'Email')).toHaveAttribute('autocomplete', /\bemail$|username/)
  await expect(field(main(page), 'Password')).toHaveAttribute('autocomplete', 'current-password')
  for (const [name, path] of [
    ['Forgot password?', '/reset-password'],
    ['Create an account', '/signup'],
  ] as const) {
    await expect(main(page).getByRole('link', { name, exact: true })).toHaveAttribute(
      'href',
      new RegExp(`^${path}(\\?|$)`),
    )
  }

  await givePassword(page, { ...customer, password: 'not the password' })
  await expectFault(field(main(page), 'Password'), SAYS.wrongPassword)
  await expect(field(main(page), 'Email')).toHaveValue(customer.email)
  await givePassword(page, customer)
  await expectAt(page, '/contact')
  const sessionCookies = async (place = context) =>
    (await place.cookies()).filter(({ name }) => /^sb-.*-auth-token/.test(name))
  // Without "Stay signed in" the session ends with the browser.
  expect((await sessionCookies()).map(({ expires }) => expires)).toContain(-1)

  const stays = await newVisitor()
  await stays.goto('/login?next=https://elsewhere.invalid/admin')
  const stay = main(stays).getByRole('checkbox', { name: 'Stay signed in', exact: true })
  await expect(stay).not.toBeChecked()
  await stay.check()
  await givePassword(stays, customer)
  await expect(stays).toHaveURL(`${SITE_URL}/customer`)
  const [cookie] = await sessionCookies(stays.context())
  expect(cookie?.expires).toBeGreaterThan(Date.now() / 1000 + 30 * 86_400)
})
