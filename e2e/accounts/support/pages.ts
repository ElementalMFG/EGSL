import { randomUUID } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { unreadable } from '../../support/contrast.ts'
import { expectNoSidewaysScroll, layoutFaults } from '../../support/layout.ts'
import type { App } from './apps.ts'
import type { Person } from './people.ts'
import { expect } from './test.ts'

// The words and steps of the sign-in pages and the Team page. What contracts/pages.md fixes is written as there.

export const SAYS = {
  wrongPassword: 'Email or password is not right.',
  wrongCode: 'That code is not right or too old.',
  // contracts/pages.md goes on with "or sign in with an email", which does not help an admin.
  paused: 'Too many tries. Wait 15 minutes',
  usedCode: 'This code was used already. Please wait for the next one.',
  noAccount: 'There is no confirmed account with this address.',
  oneApp: 'You have one code app left. Add a second one on another device.',
  lastAdmin: 'The last admin cannot be removed.',
}

/** The one next step that /login/admin shows, by its heading. */
export const STEP = {
  password: 'Enter your password',
  setupCode: 'Enter your set-up code',
  firstApp: 'Add your first code app',
  secondApp: 'Add your second code app',
  appCode: 'Enter your app code',
}

export const PHONE = { width: 390, height: 844 }
export const DESKTOP = { width: 1280, height: 800 }

export const main = (page: Page) => page.getByRole('main')
export const field = (place: Page | Locator, label: string) => place.getByLabel(label, { exact: true })
export const press = (place: Page | Locator, name: string) =>
  place.getByRole('button', { name, exact: true }).click()
export const heading = (page: Page) => page.getByRole('heading', { level: 1 })

/** This sentence somewhere in a text. Unlike with RegExp.escape(), a failure shows it as it is read. */
export const says = (sentence: string) => new RegExp(sentence.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))

/** The address shown now is this page, and leads back to `next` after signing in. */
export async function expectAt(page: Page, path: string, next?: string) {
  await expect(page).toHaveURL(
    (url) => url.pathname === path && url.searchParams.get('next') === (next ?? null),
  )
}

/** A sentence beside the field, tied to it, with the field empty and ready for the next try (FR-027). */
export async function expectFault(
  input: Locator,
  sentence: string,
  { scripts = true, keeps = '' }: { scripts?: boolean; keeps?: string } = {},
) {
  await expect(input).toHaveAccessibleDescription(says(sentence))
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toHaveValue(keeps)
  await expect(input).toBeEditable()
  // Only a script can move the focus.
  if (scripts) await expect(input).toBeFocused()
}

/** Nothing is wider than the window, cut off or on top of something else (FR-026). */
export async function expectFits(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await expectNoSidewaysScroll(page)
  expect(await layoutFaults(main(page)), `at ${size.width} by ${size.height}`).toEqual([])
}

/** WCAG 2.2 AA at both widths, and everything to be seen also on the narrowest screen (SC-007, FR-026). */
export async function expectAccessible(page: Page) {
  const before = page.viewportSize()
  await expectFits(page, { width: 320, height: 640 })
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size)
    await expectNoSidewaysScroll(page)
    // Further down, the header that stays in place lies over a field, and axe cannot judge what is covered.
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
    const { violations, incomplete } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      // Base UI puts these around what is open, to pass the focus on.
      .exclude('span[data-base-ui-focus-guard][aria-hidden="true"]:empty')
      .analyze()
    expect(
      violations.flatMap(({ id, nodes }) => nodes.map(({ target }) => `${id}: ${target.join(' ')}`)),
      `WCAG violations of ${page.url()} at ${size.width}`,
    ).toEqual([])
    // Text on a gradient or beside a glow, which axe cannot judge, is measured.
    const doubts = incomplete
      .filter(({ id }) => id === 'color-contrast')
      .flatMap(({ nodes }) =>
        nodes.map(({ target }) => ({ target: target.join(' '), why: 'left open by axe' })),
      )
    expect(await unreadable(page, doubts), `faint text at ${size.width}`).toEqual([])
  }
  if (before) await page.setViewportSize(before)
}

// Signing in ----------------------------------------------------------------------------------------

export async function givePassword(page: Page, person: Pick<Person, 'email' | 'password'>) {
  await field(main(page), 'Email').fill(person.email)
  await field(main(page), 'Password').fill(person.password)
  await press(main(page), 'Sign In')
}

export async function giveAppCode(page: Page, code: string) {
  await expect(heading(page)).toHaveText(STEP.appCode)
  await field(main(page), 'App code').fill(code)
  await press(main(page), 'Sign In')
}

/** Password and app code, from the sign-in page to wherever it leads. */
export async function signInAsAdmin(page: Page, admin: Person, app: App, next = '/admin') {
  await page.goto(next)
  await expectAt(page, '/login', next)
  await givePassword(page, admin)
  await expectAt(page, '/login/admin', next)
  await giveAppCode(page, await app.code())
  await expectAt(page, next)
}

// The set-up ----------------------------------------------------------------------------------------

export async function giveSetupCode(page: Page, code: string) {
  await expect(heading(page)).toHaveText(STEP.setupCode)
  await field(main(page), 'Set-up code').fill(code)
  await press(main(page), 'Continue')
}

/** Begins an app and returns its key, which stands on the page as text, whole or in groups of four. */
export async function beginApp(place: Page | Locator, name: string): Promise<string> {
  await field(place, 'Device name').fill(name)
  await press(place, 'Show QR code')
  const picture = place.getByRole('img', { name: 'QR code', exact: true })
  await expect(picture).toBeVisible()
  await expect
    .poll(() => picture.evaluate((image) => image instanceof HTMLImageElement && image.naturalWidth), {
      message: 'the picture of the QR code is loaded',
    })
    .toBeGreaterThan(0)
  const text = await ('goto' in place ? main(place) : place).innerText()
  const key = /\b[A-Z2-7]{4}(?: ?[A-Z2-7]{4}){7}\b/.exec(text)?.[0]
  if (!key) throw new Error('The key of the app does not stand on the page as text')
  return key.replaceAll(' ', '')
}

export async function confirmApp(place: Page | Locator, code: string) {
  await field(place, 'Code from the new app').fill(code)
  await press(place, 'Add app')
}

/** The second app is added only with this. A box that also works with scripts off. */
export const twoDevices = (page: Page) =>
  main(page).getByRole('checkbox', { name: 'Both apps are on different devices', exact: true })

// The Team page -------------------------------------------------------------------------------------

export const rowOf = (page: Page, { email }: Pick<Person, 'email'>) =>
  page.getByRole('table', { name: 'Admins', exact: true }).getByRole('row').filter({ hasText: email })

/** What stands in a row below the heading of a column. */
export async function cellOf(page: Page, person: Pick<Person, 'email'>, column: string): Promise<Locator> {
  const headings = page.getByRole('table', { name: 'Admins', exact: true }).getByRole('columnheader')
  await expect(headings.filter({ hasText: column })).toHaveCount(1)
  const place = (await headings.allTextContents()).findIndex((text) => text.trim() === column)
  // The first column holds the row's heading, which is no cell.
  return rowOf(page, person)
    .getByRole('cell')
    .nth(place - 1)
}

export const appList = (page: Page) => page.getByRole('list', { name: 'Your code apps', exact: true })

/** What begins a change may be a button or a link: with scripts off a link is the simplest way. */
export const opener = (place: Locator, name: string) => {
  const begins = { name: new RegExp(`^${RegExp.escape(name)}\\b`) }
  return place.getByRole('button', begins).or(place.getByRole('link', begins))
}

/** Each change to an admin is a form with a name of its own and a field for a fresh code. */
export const changeForm = (page: Page, name: string) => page.getByRole('form', { name, exact: true })

export async function confirmChange(form: Locator, code: string, button: string) {
  await field(form, 'App code').fill(code)
  await press(form, button)
}

export async function addAdmin(page: Page, email: string, code: string) {
  const form = changeForm(page, 'Add an admin')
  await field(form, 'Email').fill(email)
  await confirmChange(form, code, 'Add admin')
}

/** The set-up code that the page shows once: twelve letters and digits, whole or in groups of four. */
export async function shownSetupCode(page: Page): Promise<string> {
  await expect(main(page)).toContainText('valid for one hour')
  const code = setupCodeIn(await main(page).innerText())
  if (!code) throw new Error('The page shows no set-up code')
  return code
}
export const setupCodeIn = (text: string) =>
  /\b[ACDEFGHJKMNPQRTVWXY34679]{4}(?:[ -]?[ACDEFGHJKMNPQRTVWXY34679]{4}){2}\b/.exec(text)?.[0]

// The addresses of the admin area -------------------------------------------------------------------

const ADMIN = join(import.meta.dirname, '../../../app/admin')

/**
 * Every address below /admin, read from the folders, so a new page is covered by itself. Where
 * a part of it stands for something, such as the id of a booking, an id nobody has is put there. `opens` is false
 * for those and for routes: what an admin gets there is not known here.
 */
export function adminAddresses(): { path: string; opens: boolean }[] {
  let files: string[] = []
  try {
    files = readdirSync(ADMIN, { recursive: true, encoding: 'utf8' })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  const found = files
    .filter((file) => /(^|\/)(page\.tsx?|route\.ts)$/.test(file))
    .map((file) => {
      const parts = file
        .split('/')
        .slice(0, -1)
        // Groups and places for a second page are no part of the address.
        .filter((part) => !/^(\(|@)/.test(part))
      return {
        path: ['/admin', ...parts.map((part) => (part.startsWith('[') ? randomUUID() : part))].join('/'),
        opens: !file.endsWith('route.ts') && !parts.some((part) => part.startsWith('[')),
      }
    })
  const paths = found.map(({ path }) => path)
  expect(paths, 'the pages in app/admin').toEqual(expect.arrayContaining(['/admin', '/admin/team']))
  return found
}
