import { expect, test, type Locator, type Page } from '@playwright/test'

// On a slow connection the header is on screen before its scripts have arrived. A press on a menu button
// in that time is not lost: the menu opens as soon as it can.

/** Presses the button while every script file is still on its way, then lets the files through. */
async function pressEarly(page: Page, button: Locator) {
  const arrived = Promise.withResolvers<void>()
  await page.route('**/*.js*', async (route) => {
    await arrived.promise
    await route.continue()
  })
  await page.goto('/design/frame', { waitUntil: 'commit' })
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

test('an early press on the menu button opens the menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await pressEarly(page, page.getByRole('banner').getByRole('button', { name: 'Menu' }))
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
})
