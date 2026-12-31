import { expect, test, type Locator, type Page } from '@playwright/test'
import { FILLED, FOLD } from './support/header'

// On a slow connection the header is on screen before its scripts have arrived. A press on a menu button
// in that time is not lost: the menu opens as soon as it can.

/** Presses the button while every script file is still on its way, then lets the files through. */
async function pressEarly(page: Page, button: Locator, path = '/design/frame') {
  const arrived = Promise.withResolvers<void>()
  await page.route('**/*.js*', async (route) => {
    await arrived.promise
    await route.continue()
  })
  await page.goto(path, { waitUntil: 'commit' })
  await button.click()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  arrived.resolve()
}

test('an early press on a section opens its drop-down', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const services = page.getByRole('banner').getByRole('button', { name: 'Services' })
  await pressEarly(page, services)
  await expect(services).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('link', { name: 'Sample: domes' })).toBeVisible()
})

test('an early press works at the narrowest wide menu too', async ({ page }) => {
  await page.setViewportSize({ width: FOLD, height: 900 })
  const audio = page.getByRole('banner').getByRole('button', { name: 'Audio Equipment' })
  await pressEarly(page, audio, FILLED)
  await expect(audio).toHaveAttribute('aria-expanded', 'true')
  const dropDown = page.locator('[data-slot="navigation-menu-content"]')
  await expect(dropDown.getByRole('link', { name: 'Microphones' })).toBeVisible()
})

test('an early press on the menu button opens the menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await pressEarly(page, page.getByRole('banner').getByRole('button', { name: 'Menu' }))
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
})

// The router keeps the page a visitor leaves and runs its effects again when they come back, so an old
// press must not be repeated then.
for (const early of [true, false]) {
  const how = early ? 'an early press' : 'a normal press'

  test(`after ${how} a closed drop-down stays closed on the way back`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const header = page.getByRole('banner')
    const services = header.getByRole('button', { name: 'Services' })
    if (early) {
      await pressEarly(page, services)
    } else {
      await page.goto('/design/frame')
      await services.click()
    }
    await expect(services).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(services).toHaveAttribute('aria-expanded', 'false')

    await header.getByRole('link', { name: 'Contact us' }).click()
    await expect(page).toHaveURL('/contact')
    await page.goBack()
    await expect(page.getByRole('heading', { level: 1, name: 'Public frame' })).toBeVisible()
    // Long enough for a repeated press to have opened it.
    await page.waitForTimeout(500)
    await expect(services).toHaveAttribute('aria-expanded', 'false')
  })

  test(`after ${how} a closed phone menu stays closed on the way back`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const button = page.getByRole('banner').getByRole('button', { name: 'Menu' })
    const menu = page.getByRole('dialog', { name: 'Menu' })
    if (early) {
      await pressEarly(page, button)
    } else {
      await page.goto('/design/frame')
      await button.click()
    }
    await menu.getByRole('link', { name: 'Contact', exact: true }).click()
    await expect(page).toHaveURL('/contact')
    await page.goBack()
    await expect(page).toHaveURL('/design/frame')
    await page.waitForTimeout(500)
    await expect(menu).toBeHidden()
    await expect(page.getByRole('heading', { level: 1, name: 'Public frame' })).toBeVisible()
  })
}
