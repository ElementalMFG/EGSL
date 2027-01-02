import type { BrowserContext, Locator, Page } from '@playwright/test'
import { connect } from '../../../tests/db/psql.ts'
import { sql } from './database.ts'
import { codeIn, lastMail, mailCount } from './mail.ts'
import { expectAt, field, main, press, says } from './pages.ts'
import { SITE_URL } from './stack.ts'
import { expect, newAddress } from './test.ts'

// The words and steps of the pages for customers: signing in by email, registering, a new password, and the account
// in the header. What contracts/pages.md fixes is written as there.

export const TELLS = {
  sent: (address: string) =>
    `An email is on its way to ${address}. It has a code and a link, valid for one hour. If no new email comes, use the newest one you have.`,
  oldLink: 'This link no longer works.',
  usedUp: 'We cannot send email just now. Please use another way to sign in.',
  down: 'Signing in does not work just now. Please try again in a few minutes.',
  noCookies: 'Your browser blocks cookies, which signing in needs.',
  hadAccount:
    'You already had an account, so you are signed in to it. A name and password typed while registering were not used.',
}

/** Stands with every sentence that leaves a person without a way in: the contact details. */
export const HELP = /If you need us/

// Asking for an email ---------------------------------------------------------------------------------

/** Where an email is asked for, and the button that does it. */
export const ASKS = {
  '/login': 'Email me a code',
  '/signup': 'Continue',
  '/reset-password': 'Send Reset Link',
} as const
export type Asks = keyof typeof ASKS

/** The field for the address in the form of this button, whether or not the password shares the form. */
export const addressField = (page: Page, button: string) =>
  main(page)
    .locator('form')
    .filter({ has: page.getByRole('button', { name: button, exact: true }) })
    .getByRole('textbox', { name: /^Email\b/ })

export async function askForEmail(page: Page, email: string, path: Asks = '/login') {
  await addressField(page, ASKS[path]).fill(email)
  await press(main(page), ASKS[path])
}

/** The screen after that. It is the same for every address, and the page address never holds the person's. */
export async function expectSent(page: Page, email: string) {
  await expect(main(page)).toContainText(TELLS.sent(email))
  await expect(field(main(page), 'Code')).toBeEditable()
  expect(decodeURIComponent(page.url())).not.toContain(email)
}

export async function giveCode(page: Page, code: string, button = 'Sign In') {
  await field(main(page), 'Code').fill(code)
  await press(main(page), button)
}

/** Eight digits that are not these. */
export const otherCode = (code: string) => code.replace(/\d$/, (digit) => String((Number(digit) + 1) % 10))

/** From the sign-in page to wherever it leads, with the code of the newest email. */
export async function signInByEmail(page: Page, email: string) {
  const before = await mailCount(email, 'sign_in')
  await askForEmail(page, email)
  await expectSent(page, email)
  await expect.poll(() => mailCount(email, 'sign_in')).toBe(before + 1)
  await giveCode(page, codeIn(await lastMail(email, 'sign_in')))
}

/** One press on the page of the link. Opening it does nothing yet, and the secret leaves the page address. */
export async function pressLink(page: Page, link: string, button = 'Sign In') {
  await page.goto(link)
  await expect(page).toHaveURL((url) => url.pathname === '/auth/confirm' && !url.searchParams.has('token'))
  await press(main(page), button)
}

/** A link that is over may say so when it is opened, or after the press that it takes to find out. */
export async function expectOldLink(page: Page, link: string) {
  await page.goto(link)
  const old = main(page).getByText(says(TELLS.oldLink))
  const button = main(page).getByRole('button', { name: /^(Sign In|Continue)$/ })
  await expect(old.or(button)).toBeVisible()
  if (await button.isVisible()) await button.click()
  await expect(old).toBeVisible()
}

// The account in the header -----------------------------------------------------------------------------

export const header = (page: Page) => page.getByRole('banner')

/** Opens the menu. Needs scripts: the header's account arrives after the page. */
export async function openAccountMenu(page: Page): Promise<Locator> {
  await header(page)
    .getByRole('button', { name: /^Account\b/ })
    .or(header(page).locator('summary:visible').filter({ hasText: 'Account' }))
    .click()
  return page.getByRole('menu').or(header(page))
}
/** An entry may be a link, a button, or an entry of a menu in the sense of ARIA. */
export const entry = (menu: Locator, name: string) =>
  menu
    .getByRole('menuitem', { name, exact: true })
    .or(menu.getByRole('link', { name, exact: true }))
    .or(menu.getByRole('button', { name, exact: true }))

export async function signOut(page: Page) {
  await entry(await openAccountMenu(page), 'Sign out').click()
}

// Who is signed in --------------------------------------------------------------------------------------

/** Whether the account page lets this browser in. Asked without opening it, so the page stays as it is. */
export async function isSignedIn(context: BrowserContext): Promise<boolean> {
  const response = await context.request.get(`${SITE_URL}/customer`, { maxRedirects: 0 })
  if (response.status() === 307) {
    expect(new URL(response.headers().location ?? '', SITE_URL).pathname).toBe('/login')
  }
  return response.status() !== 307
}

export const sessionCookies = async (context: BrowserContext) =>
  (await context.cookies(SITE_URL)).filter(({ name }) => /^sb-.*-auth-token/.test(name))

/** Until when this browser stays signed in: to its end, or past the 30 days that an unused session lives. */
export async function expectStays(context: BrowserContext, stays: boolean) {
  const ends = (await sessionCookies(context)).map(({ expires }) => expires)
  expect(ends).not.toHaveLength(0)
  for (const end of ends) {
    if (stays) expect(end).toBeGreaterThan(Date.now() / 1000 + 30 * 86_400)
    else expect(end).toBe(-1)
  }
}

export const expectSignedOut = async (page: Page) => {
  await page.goto('/customer')
  await expectAt(page, '/login', '/customer')
}

// Faults ------------------------------------------------------------------------------------------------

/** Uses up the emails that strangers may ask for today. The clean-up after the test gives them back. */
export async function useUpEmails(): Promise<void> {
  await sql(`insert into public.sign_in_events (kind, result, address_hash, ip, email_kind)
    select 'email_request', 'ok', sha256(n::text::bytea), '${newAddress()}', 'sign_in'
      from generate_series(1, 100) n`)
}

/**
 * While `work` runs, the database gives no answer about signing in: each try must be written down first, and that
 * waits here. So the site finds out by itself, after its own limit, and no other service has to be stopped.
 */
export async function whileDown(work: () => Promise<void>): Promise<void> {
  const connection = connect()
  try {
    await connection.query('begin')
    await connection.query('lock table public.sign_in_events in exclusive mode')
    await work()
  } finally {
    // Also ends the transaction and the lock.
    await connection.close()
  }
}
