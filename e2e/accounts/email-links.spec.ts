import {
  askForEmail,
  expectSent,
  header,
  isSignedIn,
  openAccountMenu,
  pressLink,
} from './support/customer-pages.ts'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { bringSession, sessionIn } from './support/browser.ts'
import { lastMail, linkIn } from './support/mail.ts'
import { expectAccessible, expectAt, main, PHONE, press } from './support/pages.ts'
import { linkSession, makePerson } from './support/people.ts'
import { expect, test } from './support/test.ts'

// 006 T032, T033: whose link and whose account it is (research R14), and pages that lead on without scripts.

test.use({ contextOptions: { reducedMotion: 'reduce' }, actionTimeout: 10_000 })
test.describe.configure({ timeout: 90_000 })

async function askedLink(page: Page, email: string) {
  await page.goto('/login?next=/contact')
  await askForEmail(page, email)
  await expectSent(page, email)
  return linkIn(await lastMail(email, 'sign_in'))
}

test('two links in one browser: a press uses the one that its page shows, or none', async ({
  page,
  context,
  newVisitor,
}) => {
  const [mine, other] = [await makePerson(), await makePerson()]
  const asking = await newVisitor()
  const [myLink, otherLink] = [await askedLink(asking, mine.email), await askedLink(asking, other.email)]

  await page.goto(myLink)
  await expect(page).toHaveURL(/\/auth\/confirm$/)
  const second = await context.newPage()
  await second.goto(otherLink)
  await expect(second).toHaveURL(/\/auth\/confirm$/)

  await press(main(page), 'Sign In')
  await expect(main(page)).toContainText(
    'Another link was opened in this browser. Open the link from your email again.',
  )
  expect(await isSignedIn(context)).toBe(false)
  // Neither was used up.
  await press(main(second), 'Sign In')
  await expectAt(second, '/contact')
  expect((await sessionIn(context))?.user.email).toBe(other.email)
  await pressLink(page, myLink)
  await expectAt(page, '/contact')
  expect((await sessionIn(context))?.user.email).toBe(mine.email)
})

test('after a link the next page says whose account it is, until the person goes on', async ({ page }) => {
  const { email } = await makePerson()
  await pressLink(page, await askedLink(page, email))
  await expectAt(page, '/contact')
  const note = page.getByText(`Signed in as ${email}`, { exact: true })
  await expect(note).toBeVisible()
  await expectAccessible(page)
  await page.setViewportSize(PHONE)
  await expect(note).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(note).toBeHidden()

  // Also on a phone the menu says it, as a list.
  await header(page).getByRole('button', { name: 'Menu', exact: true }).click()
  const menu = page.getByRole('dialog')
  await expect(menu.getByText(email)).toBeVisible()
  // The page behind the veil is not looked at.
  const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]').analyze()
  expect(violations).toEqual([])
  await menu.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expectAt(page, '/login')
})

test('the note about the account is said aloud, and never comes back', async ({ page }) => {
  const { email } = await makePerson()
  const link = await askedLink(page, email)
  await page.goto(link)
  // A screen reader says only what comes into an element that was there before.
  const place = page.locator('[role="status"]:not(main *)')
  await place.evaluate((element) => element.setAttribute('data-before', ''))
  await press(main(page), 'Sign In')
  await expectAt(page, '/contact')
  const note = page.locator('[data-before]')
  await expect(note).toHaveText(`Signed in as ${email}`)

  // On another page and back again, without loading anything anew.
  await header(page)
    .getByRole('link', { name: / home$/ })
    .click()
  await expectAt(page, '/')
  await expect(note).toHaveText('')
  await page.goBack()
  await expectAt(page, '/contact')
  await expect(note).toHaveText('')
  await page.reload()
  await expect(header(page).getByRole('button', { name: 'Account', exact: true })).toBeVisible()
  await expect(page.getByText(`Signed in as ${email}`, { exact: true })).toBeHidden()
})

test('the note stays closed when the page is loaded again', async ({ page }) => {
  const { email } = await makePerson()
  await pressLink(page, await askedLink(page, email))
  await expectAt(page, '/contact')
  const note = page.getByText(`Signed in as ${email}`, { exact: true })
  await expect(note).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.reload()
  await expect(header(page).getByRole('button', { name: 'Account', exact: true })).toBeVisible()
  await expect(note).toBeHidden()
})

test('the header changes at once when somebody signs in', async ({ page }) => {
  const { email } = await makePerson()
  await pressLink(page, await askedLink(page, email))
  await expect((await openAccountMenu(page)).getByText(email).first()).toBeVisible()
  // By keyboard: in, along, and out again with the focus back.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  const button = header(page).getByRole('button', { name: 'Account', exact: true })
  await expect(button).toBeFocused()
  // The menu must not stay when its button goes: below 1024 pixels the phone menu holds the account.
  await button.click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.setViewportSize(PHONE)
  await expect(page.getByRole('menu')).toBeHidden()
})

test('without scripts nobody is left on an empty page', async ({ newVisitor }) => {
  const page = await newVisitor({ javaScriptEnabled: false })
  await page.goto('/login/code')
  await expectAt(page, '/login')
  // The header offers signing in here too, and leads on whoever is signed in already.
  await bringSession(page.context(), await linkSession(await makePerson()))
  await page.goto('/contact')
  await header(page).getByRole('link', { name: 'Sign In', exact: true }).click()
  await expectAt(page, '/customer')
})
