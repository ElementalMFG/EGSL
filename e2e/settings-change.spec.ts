import { expect, test } from '@playwright/test'
import { expectOneRow, expectNoSidewaysScroll } from './support/layout'

// A changed setting reaches the site without a new build (T021; FR-005, US1 scenario 6), and the header
// row still fits a phone once there is a real number in it (FR-002).
//
// The settings are shared by every page, so playwright.config.ts runs this file alone, after all the
// other projects. Keep it to one test: a second one would run at the same time.

const SETTINGS_SERVER = 'http://127.0.0.1:3199/__test'
/** The site reads the settings again after 60 seconds (research R6). */
const REFRESH_LIMIT = 100_000

// After a failure too. The site itself needs no reset: nothing runs after this, and each run builds anew.
test.afterEach(async ({ request }) => {
  const response = await request.post(`${SETTINGS_SERVER}/reset`)
  expect(response.status()).toBe(204)
})

test('a new phone number and email appear on every page as links, without a new build', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(2 * REFRESH_LIMIT + 60_000)

  // A number of its own for each retry: the site may still show the last one.
  const phone = `+1 (555) 010-010${testInfo.retry}`
  const call = `tel:+1555010010${testInfo.retry}`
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
        if (width >= 360) await expect(link).toContainText(phone)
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
  for (const width of [1280, 1024]) {
    await test.step(`${frame} at ${width} pixels`, async () => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(frame)
      const header = page.getByRole('banner')
      const menu =
        width >= 1280
          ? header.getByRole('navigation', { name: 'Main' })
          : header.getByRole('button', { name: 'Menu' })
      const link = header.getByRole('link', { name: phone })
      const contact = header.getByRole('link', { name: 'Contact us' })
      const logo = header.getByRole('link', { name: /home$/ })
      await expect(menu).toBeVisible()
      await expect(link).toContainText(phone)
      await expectOneRow(page, width >= 1280 ? [logo, menu, link, contact] : [logo, link, contact, menu])
      await expectNoSidewaysScroll(page)
    })
  }
})
