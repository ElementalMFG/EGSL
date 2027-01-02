import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import type { Locator, Page } from '@playwright/test'
import { codeApp, wrongCode } from './support/apps.ts'
import { bringSession, sessionIn } from './support/browser.ts'
import { idList, sql } from './support/database.ts'
import { lastMail, mailCount, runJobs } from './support/mail.ts'
import {
  addAdmin,
  appList,
  beginApp,
  cellOf,
  changeForm,
  confirmApp,
  confirmChange,
  expectAccessible,
  expectAt,
  expectFault,
  field,
  givePassword,
  giveSetupCode,
  heading,
  opener,
  rowOf,
  SAYS,
  setupCodeIn,
  shownSetupCode,
  signInAsAdmin,
  STEP,
  twoDevices,
} from './support/pages.ts'
import {
  type Admin,
  asServer,
  grantAdmin,
  makeAdmin,
  makePerson,
  newEmail,
  type Person,
  withToken,
} from './support/people.ts'
import { localStack, SITE_URL } from './support/stack.ts'
import { expect, test } from './support/test.ts'

// 006 T025: the ways back of a locked-out admin, and the Team page (User Story 5; FR-016, FR-018 to FR-020,
// SC-005, SC-007). Scenario 3 is tested in tests/admin/admin-reset.test.ts, and once here from end to end.

test.use({ contextOptions: { reducedMotion: 'reduce' }, actionTimeout: 10_000 })
// A whole set-up is many steps, and this computer may be busy.
test.describe.configure({ timeout: 60_000 })

const main = (page: Page) => page.getByRole('main')

/** The newest change to this admin in the audit log, and who made it. */
async function lastChange({ id }: Pick<Person, 'id'>) {
  const [row = ''] = await sql(`select action, coalesce(actor::text, 'nobody') from public.audit_log
    where table_name = 'admin_users' and record_id = '${id}' order by id desc limit 1`)
  const [action, actor] = row.split('|')
  return { action, actor }
}

/** From the password to both apps. Ends in the admin area. */
async function setUpAgain(page: Page, person: Person, code: string) {
  await page.goto('/admin')
  await expectAt(page, '/login', '/admin')
  await givePassword(page, person)
  await giveSetupCode(page, code)
  await expect(heading(page)).toHaveText(STEP.firstApp)
  await confirmApp(page, await codeApp(await beginApp(page, 'New phone')).code())
  await expect(heading(page)).toHaveText(STEP.secondApp)
  const second = codeApp(await beginApp(page, 'Tablet'))
  await twoDevices(page).check()
  await confirmApp(page, await second.code())
  await expectAt(page, '/admin')
}

test('scenario 1: with one device lost, the other one signs in, removes it and adds a new one', async ({
  page,
}) => {
  const admin = await makeAdmin()
  const [lost, kept] = admin.apps
  await signInAsAdmin(page, admin, kept, '/admin/team')
  const apps = appList(page).getByRole('listitem')
  await expect(apps).toHaveCount(2)
  await expect(page.getByText(SAYS.oneApp)).toHaveCount(0)

  await opener(apps.filter({ hasText: lost.name }), 'Remove').click()
  const removal = changeForm(page, 'Remove code app')
  await confirmChange(removal, wrongCode(...admin.apps), 'Remove')
  await expectFault(field(removal, 'App code'), SAYS.wrongCode)
  await expect(apps).toHaveCount(2)
  await confirmChange(removal, await kept.code(), 'Remove')

  // The last one stays, and the page says what to do.
  await expect(apps).toHaveCount(1)
  await expect(apps).toContainText(kept.name)
  await expect(page.getByText(SAYS.oneApp)).toBeVisible()
  await expect(opener(apps, 'Remove')).toHaveCount(0)

  const form = changeForm(page, 'Add a code app')
  await field(form, 'App code').fill(await kept.code())
  const added = codeApp(await beginApp(form, 'New phone'))
  await expectAccessible(page)
  await confirmApp(form, await added.code())
  await expect(apps).toHaveCount(2)
  await expect(apps.filter({ hasText: 'New phone' })).toHaveCount(1)
  await expect(page.getByText(SAYS.oneApp)).toHaveCount(0)
  await expect(await cellOf(page, admin, 'Code apps')).toHaveText('2')

  const names = await sql(
    `select name from public.admin_apps where user_id in (${idList([admin.id])}) order by added_at`,
  )
  expect(names).toEqual([kept.name, 'New phone'])
  await runJobs()
  await expect.poll(() => mailCount(admin.email, 'admin_app_changed')).toBe(2)
})

test('scenario 2: a second admin resets both lost apps, and the person sets up again', async ({
  page,
  newVisitor,
}) => {
  const [helper, locked] = await Promise.all([makeAdmin(), makeAdmin()])
  const old = await newVisitor()
  await bringSession(old.context(), locked.session)
  await old.goto('/admin/team')
  await expect(heading(old)).toHaveText('Team')

  await signInAsAdmin(page, helper, helper.apps[0], '/admin/team')
  // Nobody resets themself.
  await expect(opener(rowOf(page, helper), 'Reset code apps')).toHaveCount(0)
  await opener(rowOf(page, locked), 'Reset code apps').click()
  const form = changeForm(page, 'Reset code apps')
  await confirmChange(form, wrongCode(...helper.apps), 'Reset')
  await expectFault(field(form, 'App code'), SAYS.wrongCode)
  await expect(await cellOf(page, locked, 'Code apps')).toHaveText('2')
  await confirmChange(form, await helper.apps[1].code(), 'Reset')

  const code = await shownSetupCode(page)
  await expectAccessible(page)
  await expect(await cellOf(page, locked, 'Code apps')).toHaveText('0')
  // Signed out everywhere, at once.
  await old.goto('/admin/team')
  await expectAt(old, '/login', '/admin/team')
  expect((await withToken(locked.session.access_token).rpc('my_access')).data).toBe('none')
  expect(await lastChange(locked)).toEqual({ action: 'update', actor: helper.id })

  // Shown once.
  await page.goto('/admin/team')
  await expect(heading(page)).toHaveText('Team')
  expect(setupCodeIn(await main(page).innerText())).toBeUndefined()

  await setUpAgain(await newVisitor(), locked, code)
  await runJobs()
  for (const { email } of [helper, locked]) {
    const { text } = await lastMail(email, 'admin_reset')
    expect(text).not.toContain(code)
  }
})

test('scenario 3: the command gives the only admin a new set-up code', async ({ page }) => {
  const admin = await makeAdmin()
  const script = fileURLToPath(new URL('../../scripts/admin-reset.ts', import.meta.url))
  // No inherited variables, so nothing but the local stack can be reached.
  const { stdout } = await promisify(execFile)(process.execPath, [script, admin.email], {
    env: {
      PATH: process.env.PATH ?? '',
      NODE_ENV: 'test',
      NEXT_PUBLIC_SUPABASE_URL: localStack().API_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: localStack().PUBLISHABLE_KEY,
      NEXT_PUBLIC_SITE_URL: SITE_URL,
      SUPABASE_SECRET_KEY: localStack().SECRET_KEY,
      AUTH_HASH_KEY: 'unused-'.repeat(6),
      JOBS_SECRET: 'unused-'.repeat(6),
    },
  })
  const code = stdout.split('\n').find((line) => setupCodeIn(line) === line.trim() && line.trim())
  if (!code) throw new Error('The command printed no set-up code')
  expect(await lastChange(admin)).toEqual({ action: 'update', actor: 'nobody' })
  await runJobs()
  expect((await lastMail(admin.email, 'admin_reset')).text).toContain('the command on the server')
  await setUpAgain(page, admin, code)
})

test.describe('scenario 4: the Team page', () => {
  /** An admin at work on the Team page, past the sign-in page, so that their codes are all still unused. */
  async function atWork(page: Page): Promise<Admin> {
    const admin = await makeAdmin()
    await bringSession(page.context(), admin.session)
    await page.goto('/admin/team')
    await expect(heading(page)).toHaveText('Team')
    return admin
  }

  test('adds a person with a confirmed account, and shows a code to hand over', async ({
    page,
    newVisitor,
  }) => {
    const admin = await atWork(page)
    const person = await makePerson()
    const form = changeForm(page, 'Add an admin')
    await addAdmin(page, person.email, wrongCode(...admin.apps))
    await expectFault(field(form, 'App code'), SAYS.wrongCode)
    await expect(field(form, 'Email')).toHaveValue(person.email)
    await expect(rowOf(page, person)).toHaveCount(0)
    expect(await lastChange(person)).toEqual({ action: '', actor: undefined })

    await addAdmin(page, person.email, await admin.apps[0].code())
    const code = await shownSetupCode(page)
    await expect(rowOf(page, person)).toHaveCount(1)
    await expect(await cellOf(page, person, 'Last sign-in')).toHaveText('Never')
    await expect(await cellOf(page, person, 'Code apps')).toHaveText('0')
    await expect(await cellOf(page, admin, 'Last sign-in')).not.toHaveText(/^(Never|)$/)
    expect(await lastChange(person)).toEqual({ action: 'insert', actor: admin.id })
    await runJobs()
    for (const { email } of [admin, person]) {
      expect((await lastMail(email, 'admin_added')).text).not.toContain(code)
    }
    await setUpAgain(await newVisitor(), person, code)
  })

  test('adds nobody without a confirmed account', async ({ page }) => {
    const admin = await atWork(page)
    const waiting = await makePerson({ confirmed: false })
    const email = field(changeForm(page, 'Add an admin'), 'Email')
    for (const [index, address] of [newEmail(), waiting.email].entries()) {
      await addAdmin(page, address, await (admin.apps[index] ?? admin.apps[0]).code())
      await expectFault(email, SAYS.noAccount, { keeps: address })
    }
    const { data } = await asServer().from('admin_users').select('user_id').eq('user_id', waiting.id)
    expect(data).toEqual([])
  })

  test('removes an admin, who is out everywhere at once, but never the last one', async ({
    page,
    newVisitor,
  }) => {
    const admin = await atWork(page)
    const leaver = await makeAdmin()
    const open = await newVisitor()
    await signInAsAdmin(open, leaver, leaver.apps[0])
    const token = (await sessionIn(open.context()))?.access_token ?? ''
    expect((await withToken(token).rpc('is_admin')).data).toBe(true)
    await page.goto('/admin/team')
    await expect(page.getByText(SAYS.lastAdmin)).toHaveCount(0)

    await opener(rowOf(page, leaver), 'Remove').click()
    const form = changeForm(page, 'Remove admin')
    await confirmChange(form, wrongCode(...admin.apps), 'Remove')
    await expectFault(field(form, 'App code'), SAYS.wrongCode)
    await expectAccessible(page)
    await expect(rowOf(page, leaver)).toHaveCount(1)
    await confirmChange(form, await admin.apps[0].code(), 'Remove')
    await expect(rowOf(page, leaver)).toHaveCount(0)

    expect((await withToken(token).rpc('is_admin')).data).toBe(false)
    await open.goto('/admin')
    await expectAt(open, '/login', '/admin')
    expect(await lastChange(leaver)).toEqual({ action: 'delete', actor: admin.id })
    await runJobs()
    for (const { email } of [admin, leaver]) await lastMail(email, 'admin_removed')

    // Only one is left now: the page offers no removal, and the database refuses one.
    await expect(rowOf(page, admin)).toHaveCount(1)
    await expect(opener(rowOf(page, admin), 'Remove')).toHaveCount(0)
    await expect(page.getByText(SAYS.lastAdmin)).toBeVisible()
    const refused = await asServer().rpc('revoke_admin', { p_user: admin.id })
    expect(refused.error?.code).toBe('55000')
  })

  /** The set-up code below this title, which is the only one on the page, hidden parts counted. */
  async function onlyCode(page: Page, title: string) {
    await expect(main(page).getByText(title)).toBeVisible()
    await expect(main(page).getByText('valid for one hour')).toHaveCount(1)
    return shownSetupCode(page)
  }
  const resetApps = async (page: Page, person: Person, code: string) => {
    await opener(rowOf(page, person), 'Reset code apps').click()
    await confirmChange(changeForm(page, 'Reset code apps'), code, 'Reset')
    return onlyCode(page, `The code apps of ${person.email} are reset.`)
  }

  for (const scripts of [true, false]) {
    test(`resets a person again and again, each time with a new code that works, with scripts ${scripts ? 'on' : 'off'}`, async ({
      newVisitor,
    }) => {
      const page = await newVisitor({ javaScriptEnabled: scripts })
      const admin = await atWork(page)
      const person = await makeAdmin()
      await page.goto('/admin/team')
      const form = changeForm(page, 'Reset code apps')
      const hide = async () => {
        await page.getByRole('link', { name: 'Done, hide the code', exact: true }).click()
        await expectAt(page, '/admin/team')
        await expect(page.getByText('valid for one hour')).toHaveCount(0)
      }
      const codes = [await resetApps(page, person, await admin.apps[0].code())]
      await hide()
      codes.push(await resetApps(page, person, await admin.apps[1].code()))
      await hide()
      if (scripts) {
        // "Back" leads to the question, not to its old answer.
        await page.goBack()
        await expect(field(form, 'App code')).toHaveValue('')
        expect(setupCodeIn((await page.locator('body').textContent()) ?? '')).toBeFalsy()
        await confirmChange(form, await admin.apps[0].code(), 'Reset')
        codes.push(await onlyCode(page, `The code apps of ${person.email} are reset.`))
        // So does a press while the last answer still stands there.
        codes.push(await resetApps(page, person, await admin.apps[1].code()))
      }
      expect(new Set(codes).size).toBe(codes.length)

      const own = await newVisitor()
      await own.goto('/login')
      await givePassword(own, person)
      for (const old of codes.slice(0, -1)) {
        await giveSetupCode(own, old)
        await expectFault(field(main(own), 'Set-up code'), SAYS.wrongCode)
      }
      await giveSetupCode(own, codes.at(-1) ?? '')
      await expect(heading(own)).toHaveText(STEP.firstApp)
    })
  }

  test('shows only the newest set-up code, wherever it was asked for', async ({ page }) => {
    const admin = await atWork(page)
    const person = await makePerson()
    const added = `${person.email} is added.`
    await addAdmin(page, person.email, await admin.apps[0].code())
    const first = await onlyCode(page, added)
    // Where a screen reader goes on reading. The button that was pressed may be gone.
    const focused = page.locator(':focus')
    await expect(focused).toContainText(added)
    const second = await resetApps(page, person, await admin.apps[1].code())
    await expect(page.getByText(added)).toHaveCount(0)
    await expect(focused).toContainText(`The code apps of ${person.email} are reset.`)
    // Adding somebody whose set-up is open gives a new code as well.
    await addAdmin(page, person.email, await admin.apps[0].code())
    const third = await onlyCode(page, added)
    await expect(focused).toContainText(added)
    expect(new Set([first, second, third]).size).toBe(3)
    await opener(rowOf(page, person), 'Remove').click()
    await confirmChange(changeForm(page, 'Remove admin'), await admin.apps[1].code(), 'Remove')
    await expect(page.getByText(`${person.email} is removed.`)).toBeVisible()
    await expect(page.getByText('valid for one hour')).toHaveCount(0)
  })

  test('shows the fault of one question at no other', async ({ page }) => {
    const admin = await atWork(page)
    const people = await Promise.all([makePerson(), makePerson()])
    for (const person of people) await grantAdmin(person)
    await page.goto('/admin/team')
    const expectNoFault = async (form: Locator) => {
      await expect(field(form, 'App code')).toBeVisible()
      await expect(field(form, 'App code')).not.toHaveAttribute('aria-invalid')
      await expect(page.getByText(SAYS.wrongCode)).toHaveCount(0)
    }
    const cancel = (form: Locator) => form.getByRole('link', { name: 'Cancel', exact: true }).click()

    await opener(rowOf(page, people[0]), 'Remove').click()
    const removal = changeForm(page, 'Remove admin')
    await confirmChange(removal, wrongCode(...admin.apps), 'Remove')
    await expectFault(field(removal, 'App code'), SAYS.wrongCode)
    await cancel(removal)
    await expect(removal).toHaveCount(0)
    await opener(rowOf(page, people[1]), 'Reset code apps').click()
    await expectNoFault(changeForm(page, 'Reset code apps'))

    const apps = appList(page).getByRole('listitem')
    const own = changeForm(page, 'Remove code app')
    await opener(apps.nth(0), 'Remove').click()
    await confirmChange(own, wrongCode(...admin.apps), 'Remove')
    await expectFault(field(own, 'App code'), SAYS.wrongCode)
    await cancel(own)
    await expect(own).toHaveCount(0)
    await opener(apps.nth(1), 'Remove').click()
    await expectNoFault(own)
  })

  test('works with scripts off', async ({ newVisitor }) => {
    const page = await newVisitor({ javaScriptEnabled: false })
    const admin = await atWork(page)
    const person = await makePerson()
    await addAdmin(page, person.email, await admin.apps[0].code())
    await shownSetupCode(page)
    await opener(rowOf(page, person), 'Remove').click()
    await confirmChange(changeForm(page, 'Remove admin'), await admin.apps[1].code(), 'Remove')
    await expect(rowOf(page, admin)).toHaveCount(1)
    await expect(rowOf(page, person)).toHaveCount(0)
  })
})
