import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { rgb } from '../tests/design/colour'
import { CONTRACT } from '../tests/design/css'
import { expectNoSidewaysScroll } from './support/layout'
import { PAGES } from './support/pages'
import { expectApproved } from './support/picture'
import { coloursAt } from './support/pixels'
import { settled } from './support/visit'

// When something goes wrong there is a way onward: User Story 4 (T031; FR-007, FR-015, FR-026).
//
// The pages under /design/faults throw an error on the server that holds SECRET, in every request without the
// cookie FIXED; with it they show WORKS. "Try again" asks for the same address again, so only a cookie can
// differ. Reading it also keeps the error out of the build. The real pages know nothing of it.

const SECRET = 'secret-detail-42'
const FIXED = { name: 'fault', value: 'fixed' }
const WORKS = 'It works again'

const MISSING = '/no-such-page'
const SECTION = '/design/faults/section'
const PAGE = '/design/faults/page'
const FRAME = '/design/faults/frame'
const FAULTS = [SECTION, PAGE, FRAME]

const PHONE = { width: 390, height: 844 }

const mainOf = (page: Page) => page.getByRole('main')
const againOf = (page: Page) => mainOf(page).getByRole('button', { name: 'Try again' })
/** What stands in the place of a failed section. */
const noticeOf = (page: Page) =>
  mainOf(page)
    .getByRole('alert')
    .filter({ has: page.getByRole('button', { name: 'Try again' }) })

/** Opens an error page and waits until its message is there. Scripts draw it, so its button works then. */
async function open(page: Page, path: string) {
  const response = await page.goto(path)
  if (path === MISSING) {
    expect(response?.status(), `the answer for ${path}`).toBe(404)
    await expect(page.getByRole('heading', { level: 1, name: /not found/i })).toBeVisible()
  } else {
    // The answer has begun before the fault, so it is 200 and not 404.
    expect(response?.status(), `the answer for ${path}`).not.toBe(404)
    await expect(againOf(page)).toBeVisible()
  }
  await settled(page)
}

async function expectFrame(page: Page) {
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(page.getByRole('contentinfo')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
}

/** The header and footer do what they do on every page. */
async function expectWorkingFrame(page: Page, path: string) {
  for (const place of ['banner', 'contentinfo'] as const) {
    await open(page, path)
    await expectFrame(page)
    await page
      .getByRole(place)
      .getByRole('link', { name: 'Contact', exact: false })
      .filter({ visible: true })
      .last()
      .click()
    await expect(page).toHaveURL('/contact')
    await expect(page.getByRole('heading', { level: 1, name: 'Contact us' })).toBeVisible()
  }
  await page.setViewportSize(PHONE)
  await open(page, path)
  await page.getByRole('banner').getByRole('button', { name: 'Menu' }).click()
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
}

test.describe('scenario 1: an address that does not exist', () => {
  test('answers "not found" in the normal frame, with links home and to contact', async ({ page }) => {
    await open(page, MISSING)
    await expectFrame(page)
    await expect(page).toHaveTitle(/not found.*E\.G\. Sound & Lighting/i)
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).not.toHaveCount(0)
    await expect(mainOf(page).locator('a[href="/contact"]')).toBeVisible()
    await mainOf(page).locator('a[href="/"]').click()
    await expect(page).toHaveURL('/')
  })
})

test('scenario 2: a failed page keeps a working header and footer, and offers a way to contact EG', async ({
  page,
}) => {
  await expectWorkingFrame(page, PAGE)
  await page.goto(PAGE)
  await expect(againOf(page)).toBeVisible()
  await expect(mainOf(page).locator('a[href="/contact"]')).toBeVisible()
})

test('scenario 3: a failed frame shows a simple branded page', async ({ page }) => {
  await open(page, FRAME)
  await expect(page).toHaveTitle(/\S.*E\.G\. Sound & Lighting/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toHaveCount(1)
  await expect(heading).toBeVisible()
  await expect(page.getByText('E.G. Sound & Lighting').filter({ visible: true }).first()).toBeVisible()
  // It brings its own styles and typeface: the root layout has gone with the frame.
  await expect(heading).toHaveCSS('font-family', /^"?Inter\b/)
  await expect
    .poll(() => page.evaluate(() => [...document.fonts].map((face) => `${face.family}: ${face.status}`)))
    .toContain('Inter: loaded')
})

test('scenario 4: a failed section is replaced by a notice, and the rest of the page works', async ({
  page,
}) => {
  await open(page, SECTION)
  await expect(noticeOf(page)).toHaveCount(1)
  await expect(mainOf(page).getByRole('region', { name: 'Working section' })).toBeVisible()
  await expectWorkingFrame(page, SECTION)
})

test.describe('"Try again"', () => {
  for (const path of FAULTS) {
    test(`on ${path} brings back what failed, once the fault is gone`, async ({ page, context, baseURL }) => {
      await open(page, path)
      await expect(page.getByText(WORKS)).toHaveCount(0)
      await page.evaluate(() => document.documentElement.setAttribute('data-kept', ''))
      await context.addCookies([{ ...FIXED, url: baseURL! }])
      await againOf(page).click()
      // The first one: Next.js may read out the new heading in an element of its own, at the end of the page.
      await expect(page.getByText(WORKS).first()).toBeVisible()
      await expect(againOf(page)).toHaveCount(0)
      // What a visitor typed elsewhere on the page is not lost with a reload.
      if (path === SECTION) await expect(page.locator('html[data-kept]')).toHaveCount(1)
    })

    test(`on ${path} shows the message again while the fault lasts`, async ({ page }) => {
      await open(page, path)
      const answer = page.waitForResponse((response) => new URL(response.url()).pathname === path)
      await againOf(page).click()
      await (await answer).finished()
      await settled(page)
      await expect(againOf(page)).toBeVisible()
      await expect(page.locator('body')).not.toContainText(SECRET)
    })
  }
})

test.describe('scenario 5: no technical details', () => {
  /** The last ones are what React and Next.js write in place of a server error's own message. */
  const TECHNICAL =
    /\bdebug|system status|build status|stack trace|\bdigest\b|\bundefined\b|\[object|node_modules|\bat \S+ \(|\w*Error:\s|Server Components|Minified React|react\.dev/i

  for (const path of FAULTS) {
    test(`${path} shows only a reference code, and sends nothing more`, async ({ page }) => {
      await open(page, path)
      const body = page.locator('body')
      // "Error: " is also how a notice names its kind.
      expect((await body.innerText()).replaceAll(/^\s*Error:\s/gm, '')).not.toMatch(TECHNICAL)

      const line = mainOf(page).locator('p', { hasText: /^Reference\b/ })
      await expect(line).toHaveText(/^Reference(?: code)?:? ?\d{5,12}$/)
      const code = /\d+$/.exec(await line.innerText())![0]

      const html = await (await page.request.get(path)).text()
      const data = await page.request.get(path, { headers: { rsc: '1' } })
      expect(data.headers()['content-type']).toContain('text/x-component')
      const sent = { html, data: await data.text(), page: await page.content() }
      // The server's log has the same code beside the whole error.
      expect(sent.data).toContain(`"digest":"${code}"`)
      const scripts = await page
        .locator('script[src]')
        .evaluateAll((all) => all.map((script) => (script as HTMLScriptElement).src))
      expect(scripts).not.toHaveLength(0)
      for (const src of scripts) Object.assign(sent, { [src]: await (await page.request.get(src)).text() })
      for (const [name, text] of Object.entries(sent)) {
        expect(text.includes(SECRET), `the error's own text in: ${name}`).toBe(false)
      }
    })
  }

  test('no page shows debug or status information', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'the words are the same everywhere')
    for (const path of [...PAGES.map((one) => one.path), MISSING]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const text = (await page.locator('body').innerText()).replaceAll(/^\s*Error:\s/gm, '')
      expect(text, path).not.toMatch(TECHNICAL)
    }
  })
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  // A failed page or frame is not here: Next.js then sends an empty document that only scripts fill.
  test('"not found" is complete', async ({ page }) => {
    expect((await page.goto(MISSING))?.status()).toBe(404)
    await expectFrame(page)
    await expect(mainOf(page).locator('a[href="/"]')).toBeVisible()
    await mainOf(page).locator('a[href="/contact"]').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Contact us' })).toBeVisible()
  })

  test('a failed section leaves the rest of the page', async ({ page }) => {
    await page.goto(SECTION)
    await expectFrame(page)
    await expect(mainOf(page).getByRole('region', { name: 'Working section' })).toBeVisible()
    await expect(page.locator('body')).not.toContainText(SECRET)
  })
})

test.describe('the look', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  for (const path of [MISSING, ...FAULTS]) {
    test(`${path} has the haze`, async ({ page }) => {
      await open(page, path)
      // Only the ground is left: nothing that stands on the haze.
      await page.addStyleTag({
        content:
          'header, footer, main, main *, header *, footer *, body > a { visibility: hidden !important }',
      })
      const { width, height } = await page.evaluate(() => ({
        width: document.documentElement.clientWidth,
        height: document.documentElement.scrollHeight,
      }))
      const glows = [
        { name: 'neon-purple', x: 0.2, y: 0.5 },
        { name: 'neon-green', x: 0.8, y: 0.2 },
        { name: 'neon-cyan', x: 0.4, y: 0.8 },
      ]
      const picture = await page.screenshot({ scale: 'css', fullPage: true })
      const shown = await coloursAt(
        page,
        picture,
        glows.map(({ x, y }) => [x * width, y * height]),
      )
      const most = rgb(CONTRACT.get('glow')!)
      for (const [i, { name }] of glows.entries()) {
        for (const [channel, strength] of rgb(CONTRACT.get(name)!).entries()) {
          // As in look.spec.ts: its own tenth, and never more than all three together.
          expect(shown[i]![channel], `${name}: ${shown[i]}`).toBeGreaterThanOrEqual(strength * 0.081 - 2)
          expect(shown[i]![channel], `${name}: ${shown[i]}`).toBeLessThanOrEqual(most[channel]! + 2)
        }
      }
    })
  }

  // The failed section and the failed page belong in PAGES, which brings all of this. These two cannot be
  // there: one answers 404, the other has no header and footer.
  for (const { path, name } of [
    { path: MISSING, name: 'page-not-found' },
    { path: FRAME, name: 'failed-frame' },
  ]) {
    test(`${path} is accessible and fits a narrow phone`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await open(page, path)
      await expectNoSidewaysScroll(page)
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' ')}`)).toEqual(
        [],
      )
    })

    test(`${path} looks as approved`, async ({ page }) => {
      test.skip(!/^(desktop|mobile)$/.test(test.info().project.name), 'pictures are of Chromium only')
      test.setTimeout(90_000)
      await open(page, path)
      await expectApproved(page, name, true)
    })
  }

  test('the failed section and the failed page are in PAGES', () => {
    expect(PAGES.map(({ path }) => path)).toEqual(expect.arrayContaining([SECTION, PAGE]))
  })
})
