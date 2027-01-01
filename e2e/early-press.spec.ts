import { expect, test, type Locator, type Page } from '@playwright/test'
import { FILLED, FOLD } from './support/header'

// On a slow connection the header is on screen before its scripts have arrived. A press on a menu button
// in that time is not lost: the menu opens as soon as it can.

/** Presses the button while every script file is still on its way, then lets the files through. */
async function pressEarly(
  page: Page,
  button: Locator,
  path = '/design/frame',
  beforeScripts?: () => Promise<void>,
) {
  const arrived = Promise.withResolvers<void>()
  await page.route('**/*.js*', async (route) => {
    await arrived.promise
    await route.continue()
  })
  await page.goto(path, { waitUntil: 'commit' })
  await button.click()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await beforeScripts?.()
  arrived.resolve()
}

/**
 * Presses early, and the button's menu is replaced before the scripts arrive. The server sends the wide menu
 * twice, the second time with the visitor's address, and a small script of React swaps the first one for the
 * second a moment after it is on screen. The two are the same but for the mark of the current section. A press
 * between them happens about once in 400 times, so here an equal copy takes the menu's place every time.
 */
async function pressBeforeSwap(page: Page, button: Locator) {
  const faults: Error[] = []
  page.on('pageerror', (fault) => faults.push(fault))
  await pressEarly(page, button, '/design/frame', async () => {
    const pressed = await button.elementHandle()
    await button.evaluate((element) => {
      // The phone button stands in no menu. The server sends it once, so this is a precaution for it.
      const menu = element.closest('nav') ?? element
      menu.replaceWith(menu.cloneNode(true))
    })
    expect(await pressed?.evaluate((element) => element.isConnected), 'the pressed button is gone').toBe(
      false,
    )
  })
  // React has taken over the copy without a complaint, so its button works. An open menu hides the header
  // from getByRole.
  const taken = () =>
    page
      .locator('header button')
      .evaluateAll((all) =>
        all.every((one) => Object.keys(one).some((key) => key.startsWith('__reactProps$'))),
      )
  await expect.poll(taken).toBe(true)
  expect(faults).toEqual([])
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

test('an early press on a section is not lost when its menu is replaced', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const services = page.getByRole('banner').getByRole('button', { name: 'Services' })
  await pressBeforeSwap(page, services)
  await expect(services).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('link', { name: 'Sample: domes' })).toBeVisible()
})

test('an early press on the menu button is not lost when the button is replaced', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await pressBeforeSwap(page, page.getByRole('banner').getByRole('button', { name: 'Menu' }))
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
})

// React answers a press on a button it is just taking over by itself. Repeating it as well would close the menu.
for (const [name, width] of [
  ['Services', 1440],
  ['Menu', 390],
] as const) {
  test(`a press on "${name}" while React takes over the header counts once`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript((label) => {
      const taken = (element: Element) => Object.keys(element).some((key) => key.startsWith('__reactProps$'))
      const { port1, port2 } = new MessageChannel()
      port1.onmessage = () => {
        const link = document.querySelector('header a')
        const button = [...document.querySelectorAll('header button')].find((one) =>
          one.textContent.startsWith(label),
        )
        if (!link || !button || !taken(link)) return port2.postMessage(null)
        // The page is taken over in parts, and the header's links come before its buttons.
        document.documentElement.dataset.pressed = button.closest('[data-ready]') ? 'late' : 'in time'
        // Unlike click(), this lets a second press happen inside the first, as a visitor's press does.
        button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
      }
      port2.postMessage(null)
    }, name)
    await page.goto('/design/frame')
    await expect(page.locator('html')).toHaveAttribute('data-pressed', 'in time')
    // Long enough for a repeated press to have closed it.
    await page.waitForTimeout(500)
    await expect(
      name === 'Menu'
        ? page.getByRole('dialog', { name: 'Menu' })
        : page.getByRole('link', { name: 'Sample: domes' }),
    ).toBeVisible()
  })
}

// The router keeps the page a visitor leaves and runs its effects again when they come back, so an old
// press must not be repeated then.
for (const [how, press] of [
  ['an early press', pressEarly],
  ['an early press on a replaced menu', pressBeforeSwap],
  ['a normal press', null],
] as const) {
  test(`after ${how} a closed drop-down stays closed on the way back`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const header = page.getByRole('banner')
    const services = header.getByRole('button', { name: 'Services' })
    if (press) {
      await press(page, services)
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
    if (press) {
      await press(page, button)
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
