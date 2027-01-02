import { bringSession } from './support/browser.ts'
import { makeAdmin, makePerson } from './support/people.ts'
import {
  addAdmin,
  beginApp,
  changeForm,
  DESKTOP,
  expectAt,
  field,
  givePassword,
  heading,
  PHONE,
  setupCodeIn,
  shownSetupCode,
  signInAsAdmin,
} from './support/pages.ts'
import { expect, test } from './support/test.ts'

// 006 T026, T028, T029: what the other flows leave open. The failed page of the admin area is a sample in
// e2e/errors.spec.ts, because nothing makes the real service fail on demand.

test('a form that is on its way cannot be sent again, and says that it is', async ({ page }) => {
  const person = await makePerson()
  const answer = Promise.withResolvers<void>()
  let sent = 0
  await page.route('**/login*', async (route) => {
    if (route.request().method() === 'POST') {
      sent++
      await answer.promise
    }
    await route.continue()
  })
  await page.goto('/login')
  await givePassword(page, { ...person, password: 'not the password' })
  const busy = page.getByRole('button', { name: 'Signing in' })
  await expect(busy).toHaveAttribute('aria-disabled', 'true')
  await busy.click({ force: true })
  await field(page, 'Password').press('Enter')
  answer.resolve()
  await expect(field(page, 'Password')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeEnabled()
  expect(sent).toBe(1)
})

test('a page of the admin area that takes long is waited for inside the frame', async ({ page }) => {
  const admin = await makeAdmin()
  await signInAsAdmin(page, admin, admin.apps[0])
  await expect(heading(page)).toHaveText('Dashboard')
  await page.waitForLoadState('networkidle')

  const answer = Promise.withResolvers<void>()
  await page.route('**/admin/team*', async (route) => {
    // What Next.js fetches ahead only tells it which page that is.
    if (!route.request().headers()['next-router-prefetch']) await answer.promise
    await route.continue()
  })
  const nav = page.getByRole('navigation', { name: 'Admin', exact: true })
  await nav.getByRole('link', { name: 'Team' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toBeAttached()
  await expect(nav).toBeVisible()
  answer.resolve()
  await expect(heading(page)).toHaveText('Team')
  await expect(page.getByText('Loading', { exact: true })).toHaveCount(0)
})

test('a set-up code is not shown again to somebody who comes back to the page', async ({ page }) => {
  const admin = await makeAdmin()
  const person = await makePerson()
  await signInAsAdmin(page, admin, admin.apps[0], '/admin/team')
  await addAdmin(page, person.email, await admin.apps[1].code())
  await shownSetupCode(page)

  await page
    .getByRole('navigation', { name: 'Admin', exact: true })
    .getByRole('link', { name: 'Dashboard' })
    .click()
  await expect(heading(page)).toHaveText('Dashboard')
  await page.goBack()
  await expectAt(page, '/admin/team')
  await expect(heading(page)).toHaveText('Team')
  // Hidden parts count too.
  expect(setupCodeIn((await page.locator('body').textContent()) ?? '')).toBeFalsy()
})

for (const { how, viewport, javaScriptEnabled } of [
  { how: 'at the side of a wide screen', viewport: DESKTOP, javaScriptEnabled: true },
  { how: 'in the menu of a phone', viewport: PHONE, javaScriptEnabled: true },
  { how: 'on a phone with scripts off', viewport: PHONE, javaScriptEnabled: false },
]) {
  test(`"Sign out" ${how} ends this device only`, async ({ newVisitor }) => {
    const admin = await makeAdmin()
    const elsewhere = await newVisitor()
    await bringSession(elsewhere.context(), admin.session)

    const page = await newVisitor({ viewport, javaScriptEnabled })
    await signInAsAdmin(page, admin, admin.apps[0], '/admin/team')
    await expect(heading(page)).toHaveText('Team')
    if (viewport === PHONE && javaScriptEnabled) {
      await page.getByRole('button', { name: 'Menu', exact: true }).click()
    }
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    await expectAt(page, '/login')
    await expect(heading(page)).toHaveText('Sign In')

    // Nothing of the admin area comes back, neither by "Back" nor by its address.
    await page.goBack()
    await expect(heading(page)).toHaveText('Sign In')
    await expect(page.getByText(admin.email)).toHaveCount(0)
    await page.goto('/admin/team')
    await expectAt(page, '/login', '/admin/team')

    await elsewhere.goto('/admin/team')
    await expect(heading(elsewhere)).toHaveText('Team')
  })
}

test('the QR code is as large as a phone allows', async ({ page }) => {
  const admin = await makeAdmin()
  await page.setViewportSize(PHONE)
  await signInAsAdmin(page, admin, admin.apps[0], '/admin/team')
  const form = changeForm(page, 'Add a code app')
  await field(form, 'App code').fill(await admin.apps[1].code())
  await beginApp(form, 'New phone')
  const box = await form.getByRole('img', { name: 'QR code' }).boundingBox()
  expect(box?.width).toBeGreaterThanOrEqual(260)
  expect(box?.height).toBe(box?.width)
})
