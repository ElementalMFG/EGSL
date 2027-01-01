import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { expectFilledHeader, FILLED, FILLED_WIDTHS, FOLD } from './support/header'
import { expectOneRow, expectNoSidewaysScroll } from './support/layout'
import { visit } from './support/visit'

// A changed setting reaches the site without a new build (T021; FR-005, US1 scenario 6), the header row
// still fits a phone once there is a real number in it (FR-002), and the contact page needs no scripts, also
// when the settings cannot be read (T057; FR-004).
//
// The settings are shared by every page, so playwright.config.ts runs this file alone, after all the
// other projects, and its tests run one after the other.
test.describe.configure({ mode: 'default' })

const SETTINGS_SERVER = 'http://127.0.0.1:3199/__test'
/**
 * The site reads the settings again after 60 seconds (research R6). A page built just before that keeps the old
 * ones for another 60, so a change can take two minutes; the limit of FR-005 is five.
 */
const REFRESH_LIMIT = 150_000

/** Whether the number can be read in the header, or in what opens over the page beside it. */
const canRead = (page: Page, phone: string) =>
  page.evaluate((number) => {
    const shown = (element: Element) => {
      if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false
      for (let part: Element | null = element; part; part = part.parentElement) {
        // Text for screen readers only stands in a box of one pixel, or is clipped away.
        const { width, height } = part.getBoundingClientRect()
        const { overflow, clipPath } = getComputedStyle(part)
        if (overflow !== 'visible' && (width <= 2 || height <= 2 || clipPath !== 'none')) return false
      }
      const { left, right, top, bottom } = element.getBoundingClientRect()
      return left >= 0 && top >= 0 && right <= window.innerWidth && bottom <= window.innerHeight
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const element = walker.currentNode.parentElement
      if (!element || element.closest('main, footer, script, noscript')) continue
      if (walker.currentNode.nodeValue?.includes(number) && shown(element)) return true
    }
    return false
  }, phone)

/** Presses Tab until the focus is there: only then does a browser show it as a keyboard user's. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 30; i++) {
    if (await target.evaluate((element) => element === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  throw new Error(`Tab never reaches ${target}`)
}

// After a failure too. The site itself needs no reset: nothing runs after this, and each run builds anew.
test.afterEach(async ({ request }) => {
  const response = await request.post(`${SETTINGS_SERVER}/reset`)
  expect(response.status()).toBe(204)
})

/** Opens the contact page as a browser without scripts shows it. */
async function contactWithoutScripts(browser: Browser, look: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  expect((await page.goto('/contact'))?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await look(page)
  await context.close()
}

test('a new phone number and email appear on every page as links, without a new build', async ({
  page,
  request,
  browser,
}, testInfo) => {
  test.setTimeout(3 * REFRESH_LIMIT + 120_000)

  // A number of its own for each retry: the site may still show the last one.
  // 14 characters, as a number in the United States is written.
  const phone = `(555) 010-010${testInfo.retry}`
  const call = `tel:555010010${testInfo.retry}`
  const email = `sample${testInfo.retry}@example.com`
  const paths = ['/', '/contact']
  const pages = () =>
    Promise.all(paths.map(async (path) => (await request.get(path, { timeout: 10_000 })).text()))

  for (const html of await pages()) {
    expect(html).toContain('</footer>')
    expect(html).not.toContain(call)
  }

  const change = await request.put(`${SETTINGS_SERVER}/settings`, {
    data: { 'contact.phone': phone, 'contact.email': email },
  })
  expect(change.status()).toBe(204)

  await expect
    .poll(
      async () => (await pages()).map((html) => html.includes(call) && html.includes(`mailto:${email}`)),
      {
        message: 'the new phone number and email on every page',
        timeout: REFRESH_LIMIT,
        intervals: [2_000],
      },
    )
    .toEqual(paths.map(() => true))

  for (const path of paths) {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(path)
    for (const area of [page.getByRole('banner'), page.getByRole('contentinfo')]) {
      const link = area.getByRole('link', { name: phone })
      await expect(link).toBeVisible()
      await expect(link).toHaveAttribute('href', call)
      await expect(area.getByText('TODO(owner): phone number')).toHaveCount(0)
    }
    await expect(page.getByRole('contentinfo').getByRole('link', { name: email })).toHaveAttribute(
      'href',
      `mailto:${email}`,
    )

    for (const width of [390, 360, 320]) {
      await test.step(`${path} at ${width} pixels`, async () => {
        await page.setViewportSize({ width, height: 844 })
        const header = page.getByRole('banner')
        // Below 360 pixels the number may become a call button that names it.
        const link = header.getByRole('link', { name: phone })
        await expect(link).toBeVisible()
        await expect(link).toHaveAttribute('href', call)
        if (width >= 360) await expect.poll(() => canRead(page, phone)).toBe(true)
        await expectOneRow(page, [
          header.getByRole('link', { name: /home$/ }),
          link,
          header.getByRole('link', { name: 'Contact us' }),
          header.getByRole('button', { name: 'Menu' }),
        ])
        await expectNoSidewaysScroll(page)
      })
    }
  }

  // The filled menu, just above and below the width where it folds: 1280 is its tightest fit.
  const frame = '/design/frame'
  await expect
    .poll(async () => (await request.get(frame)).text(), { timeout: REFRESH_LIMIT, intervals: [2_000] })
    .toContain(call)
  for (const width of [FOLD, FOLD - 1, 1024]) {
    await test.step(`${frame} at ${width} pixels`, async () => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(frame)
      const header = page.getByRole('banner')
      const menu =
        width >= FOLD
          ? header.getByRole('navigation', { name: 'Main' })
          : header.getByRole('button', { name: 'Menu' })
      const link = header.getByRole('link', { name: phone })
      const contact = header.getByRole('link', { name: 'Contact us' })
      const logo = header.getByRole('link', { name: /home$/ })
      await expect(menu).toBeVisible()
      if (width < FOLD) await expect.poll(() => canRead(page, phone)).toBe(true)
      await expectOneRow(page, width >= FOLD ? [logo, menu, link, contact] : [logo, link, contact, menu])
      await expectNoSidewaysScroll(page)
    })
  }

  // The same with a basket, "Sign In" and "Get Started" in their places (US1 scenario 9).
  expect((await request.get(FILLED)).status(), `the answer for ${FILLED}`).toBe(200)
  await expect
    .poll(async () => (await request.get(FILLED)).text(), { timeout: REFRESH_LIMIT, intervals: [2_000] })
    .toContain(call)
  for (const width of FILLED_WIDTHS) {
    await test.step(`${FILLED} at ${width} pixels`, async () => {
      await visit(page, FILLED, { width, height: 844 })
      const link = page.getByRole('banner').getByRole('link', { name: phone })
      await expect(link).toHaveAttribute('href', call)
      await expectFilledHeader(page, width, link)

      const written = await canRead(page, phone)
      // Written out where there is room; below 360 pixels and in a full row it may be a call button.
      if (width === 1920 || (width < FOLD && width >= 360)) expect(written, 'the number as text').toBe(true)
      if (written || width < FOLD) return

      await link.hover()
      await expect.poll(() => canRead(page, phone), 'when it is pointed at').toBe(true)
      await page.mouse.move(width / 2, 700)
      await expect.poll(() => canRead(page, phone), 'when the pointer has left').toBe(false)
      await tabTo(page, link)
      await expect.poll(() => canRead(page, phone), 'with the keyboard focus on it').toBe(true)
      // What appears over the page can be sent away again (WCAG 1.4.13).
      await page.keyboard.press('Escape')
      await expect.poll(() => canRead(page, phone), 'after Escape').toBe(false)
      await expect(link).toBeFocused()
    })
  }

  // Both ways to write a number still fit a phone when the visitor widens the text spacing (WCAG 1.4.12).
  const long = `+1 ${phone}`
  for (const number of [phone, long]) {
    if (number === long) {
      const longer = await request.put(`${SETTINGS_SERVER}/settings`, { data: { 'contact.phone': long } })
      expect(longer.status()).toBe(204)
    }
    for (const path of ['/contact', FILLED]) {
      await expect
        .poll(async () => (await request.get(path)).text(), { timeout: REFRESH_LIMIT, intervals: [2_000] })
        .toContain(number === long ? call.replace('tel:', 'tel:+1') : call)
      for (const width of [390, 360]) {
        for (const spacing of ['normal', 'wider']) {
          await test.step(`${path} at ${width} pixels with ${number} and ${spacing} spacing`, async () => {
            await visit(page, path, { width, height: 844 })
            if (spacing === 'wider') {
              await page.addStyleTag({
                content:
                  '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important }',
              })
            }
            const header = page.getByRole('banner')
            const link = header.getByRole('link', { name: number })
            const contact = header.getByRole('link', { name: 'Contact us' })
            const menu = header.getByRole('button', { name: 'Menu' })
            await expect(menu).toBeInViewport({ ratio: 1 })
            await expectOneRow(page, [header.getByRole('link', { name: /home$/ }), link, contact, menu])
            await expectNoSidewaysScroll(page)
            expect(await canRead(page, number), 'the number as text').toBe(true)
            const lines = await link.evaluate((element) => element.getBoundingClientRect().height)
            if (spacing === 'normal' && number === phone) expect(lines, 'on one line').toBeLessThanOrEqual(45)
          })
        }
      }
    }
  }

  await test.step('/contact without scripts', () =>
    contactWithoutScripts(browser, async (page) => {
      const main = page.getByRole('main')
      const call = main.getByRole('link', { name: long })
      await expect(call).toBeVisible()
      await expect(call).toHaveAttribute('href', /^tel:\+1/)
      await expect(main.getByRole('link', { name: email })).toBeVisible()
      for (const name of ['Facebook', 'Instagram']) {
        await expect(main.getByRole('link', { name })).toBeVisible()
      }
    }))
})

test('when the settings cannot be read, the contact page says so without scripts', async ({
  request,
  browser,
}) => {
  test.setTimeout(REFRESH_LIMIT + 60_000)
  expect((await request.post(`${SETTINGS_SERVER}/fail`)).status()).toBe(204)
  await expect
    .poll(async () => (await request.get('/contact')).text(), {
      message: 'the site has noticed: neither a number nor its TODO is left',
      timeout: REFRESH_LIMIT,
      intervals: [2_000],
    })
    .not.toMatch(/tel:|TODO\(owner\): phone number/)
  await contactWithoutScripts(browser, async (page) => {
    const main = page.getByRole('main')
    // What is wrong, and what to do.
    await expect(main.getByText(/contact details.*\b(cannot|could not|unavailable)\b/i)).toBeVisible()
    await expect(main.getByText(/try again/i)).toBeVisible()
    await expect(main.locator('[data-slot="skeleton"]')).toHaveCount(0)
  })
})
