import { expect, type Locator, type Page } from '@playwright/test'
import { sampleNav, type NavEntry } from '../../lib/navigation/site-nav'
import { expectNoSidewaysScroll, expectOneRow } from './layout'

// The header with sample contents in its account and basket places (US1 scenario 9, FR-002). shell.spec.ts
// measures it with a missing phone number, settings-change.spec.ts with a real one.

export const FILLED = '/design/frame/filled'
/** The one width from which the wide menu shows. */
export const FOLD = 1280
export const FILLED_WIDTHS = [1920, 1600, 1440, 1366, 1280, 1279, 1024, 820, 768, 390, 360, 320]
/** What stands in the two places. They are buttons, because their pages do not exist yet. */
export const SAMPLES = [/basket/i, 'Sign In', 'Get Started']

const headerOf = (page: Page) => page.getByRole('banner')

/**
 * The entries of the wide menu, in order. "Contact" may be missing: the contact button beside the menu
 * leads to the same page.
 */
export async function expectWideMenu(page: Page, nav: readonly NavEntry[]): Promise<Locator[]> {
  const menu = headerOf(page).getByRole('navigation', { name: 'Main' })
  const entries = menu.getByRole('link').or(menu.getByRole('button'))
  const labels = async () => (await entries.allTextContents()).map((text) => text.trim())
  const all = nav.map(({ label }) => label)
  const needed = all.filter((label) => label !== 'Contact')
  await expect
    .poll(async () => (await labels()).filter((label) => label !== 'Contact'), 'the wide menu')
    .toEqual(needed)
  const shown = await labels()
  if (shown.includes('Contact')) expect(shown).toEqual(all)
  return entries.all()
}

/** The business name can be read beside the tile, not only heard. */
export async function expectNamed(logo: Locator) {
  const name = logo.getByText('E.G. Sound & Lighting')
  await expect(name).toBeVisible()
  expect((await name.boundingBox())?.width, 'the width of the name').toBeGreaterThan(50)
}

/** Everything in the header is whole and on one row; what a narrow row has no room for is in the menu. */
export async function expectFilledHeader(page: Page, width: number, phone: Locator) {
  const header = headerOf(page)
  const logo = header.getByRole('link', { name: /home$/ })
  const contact = header.getByRole('link', { name: 'Contact us' })
  const menuButton = header.getByRole('button', { name: 'Menu' })
  const samples = SAMPLES.map((name) => header.getByRole('button', { name }))
  const row = [logo, phone, contact]
  for (const one of row) await expect(one).toBeVisible()

  const missing: (string | RegExp)[] = []
  if (width >= FOLD) {
    await expect(menuButton).toBeHidden()
    row.push(...(await expectWideMenu(page, sampleNav)), ...samples)
    for (const sample of samples) await expect(sample).toBeVisible()
    await expectNamed(logo)
  } else {
    await expect(menuButton).toBeVisible()
    await expect(header.getByRole('navigation', { name: 'Main' })).toBeHidden()
    row.push(menuButton)
    for (const [i, sample] of samples.entries()) {
      if (await sample.isVisible()) row.push(sample)
      else missing.push(SAMPLES[i]!)
    }
  }

  // The order of the places is the builder's, so the row is read from left to right.
  const placed = await Promise.all(row.map(async (item) => ({ item, x: (await item.boundingBox())?.x ?? 0 })))
  await expectOneRow(
    page,
    placed.toSorted((a, b) => a.x - b.x).map(({ item }) => item),
  )
  await expectNoSidewaysScroll(page)

  if (missing.length === 0) return
  await menuButton.click()
  const menu = page.getByRole('dialog', { name: 'Menu' })
  for (const name of missing) await expect(menu.getByRole('button', { name })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
}
