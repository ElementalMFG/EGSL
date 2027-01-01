import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { visit } from './support/visit'

// Nothing jumps while a page arrives in pieces, as it does on a slow network (SC-005). The speed test
// meets such a moment only by chance. playwright.config.ts runs this file in Chromium only, and no other
// browser measures layout shifts.

const LIMIT = 0.1
const SIZES = [
  { width: 390, height: 844 },
  { width: 412, height: 839 },
  { width: 430, height: 932 },
  { width: 1440, height: 900 },
]
const CUTS = [
  { where: 'before the title', at: (html: string) => after(html, '<h1') - '<h1'.length },
  { where: 'after the title', at: (html: string) => after(html, '</h1>') },
]

declare global {
  interface Window {
    shifted: number
  }
}

/** The place just after the first `text` that follows `start`. */
function after(html: string, text: string, start = 0) {
  const at = html.indexOf(text, start)
  if (at < 0) throw new Error(`the page has no ${text}`)
  return at + text.length
}

/**
 * One page of the site in two parts, of which the second waits for `sendRest`. A route cannot answer in parts,
 * so a small server does, which knows this page only. All else the browser asks for goes to the site itself.
 */
async function inTwoParts(page: Page, site: string, path: string, cut: (html: string) => number) {
  const whole = await fetch(new URL(path, site))
  const html = await whole.text()
  const at = cut(html)
  const rest = Promise.withResolvers<void>()
  const server = createServer(async (request, response) => {
    if (request.url !== path) {
      response.writeHead(404).end()
      return
    }
    response.writeHead(whole.status, { 'content-type': 'text/html; charset=utf-8' })
    response.write(html.slice(0, at))
    await rest.promise
    response.end(html.slice(at))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { origin } = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)
  const address = origin + path
  await page.route(
    (url) => url.origin === origin && url.href !== address,
    (route) => {
      const url = new URL(route.request().url())
      url.host = new URL(site).host
      return route.continue({ url: url.href })
    },
  )
  return {
    address,
    sendRest: rest.resolve,
    close: () => {
      rest.resolve()
      server.closeAllConnections()
      server.close()
    },
  }
}

const frames = (page: Page) =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))

/** Adds up every layout shift from the start of the page. */
const watchShifts = (page: Page) =>
  page.addInitScript(() => {
    window.shifted = 0
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.shifted += (entry as PerformanceEntry & { value: number }).value
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })

/** Waits until this is painted for good: in its own typeface, and after it has faded in. */
async function painted(page: Page, last: Locator) {
  await expect(last).toBeInViewport()
  await last.evaluate(async (element) => {
    await document.fonts.ready
    // The parts of the hero fade in one after the other.
    for (let part: Element | null = element; part; part = part.parentElement) {
      await Promise.all(
        part
          .getAnimations()
          .filter((one) => one.effect?.getComputedTiming().endTime !== Infinity)
          .map((one) => one.finished),
      )
    }
  })
  await frames(page)
  // The browser notes its first picture a moment after it has painted it.
  await expect
    .poll(() => page.evaluate(() => performance.getEntriesByName('first-contentful-paint').length))
    .toBe(1)
}

/** The last words of the page. */
const ending = (page: Page) => page.getByRole('contentinfo').getByText(/All rights reserved/)

/** Lets the rest come and says how much everything has shifted, and from where to where `part` has moved. */
async function shiftWithRest(page: Page, sendRest: () => void, part: Locator) {
  await expect(ending(page), 'the rest is not there yet').toHaveCount(0)
  const before = await part.boundingBox()
  sendRest()
  await page.waitForLoadState()
  await expect(ending(page)).toBeVisible()
  await frames(page)
  const now = await part.boundingBox()
  const shift = await page.evaluate(() => window.shifted)
  const text = `shift ${shift.toFixed(3)}, from ${before?.y.toFixed(0)} to ${now?.y.toFixed(0)}`
  test.info().annotations.push({ type: 'measured', description: text })
  return { shift, text }
}

test.skip(({ isMobile }) => isMobile, 'the sizes are set here')

for (const size of SIZES) {
  for (const { where, at } of CUTS) {
    test(`the home page cut ${where} does not jump at ${size.width} by ${size.height}`, async ({
      page,
      baseURL,
    }) => {
      const site = await inTwoParts(page, baseURL!, '/', at)
      try {
        await page.setViewportSize(size)
        await watchShifts(page)
        await page.goto(site.address, { waitUntil: 'commit' })
        const title = page.getByRole('heading', { level: 1 })
        const label = page.getByRole('main').getByText('Equipment Rentals', { exact: true }).first()
        const last = where === 'after the title' ? title : label
        await painted(page, last)
        await expect(title).toHaveCount(where === 'after the title' ? 1 : 0)
        const { shift, text } = await shiftWithRest(page, site.sendRest, last)
        expect(shift, text).toBeLessThan(LIMIT)
      } finally {
        site.close()
      }
    })
  }
}

// The height the words get in advance (`hero-words`) is a number in app/globals.css. Were it more than they
// need, they would stand above the middle. One size for each number, and the sizes around them.
test('the height kept for the words of the home page is never more than they need', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await visit(page, '/')
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [360, 640],
    [412, 839],
    [700, 1000],
    [1024, 768],
    [1280, 720],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height })
    const { kept, needed } = await page.locator('.hero-words').evaluate((words: HTMLElement) => {
      const tall = () => words.getBoundingClientRect().height
      const kept = tall()
      words.style.minHeight = '0'
      const needed = tall()
      words.style.minHeight = ''
      return { kept, needed }
    })
    expect.soft(kept, `the height of the words at ${width} x ${height}`).toBe(needed)
  }
})

/** Where the HTML is cut: of all places in and just before the footer, those that moved the most. */
const FOOTER_CUTS = {
  'before the footer': (html: string) => after(html, '</main>'),
  'at the start of the footer': (html: string) => after(html, '</div>', after(html, '<footer')),
  'after the name in the footer': (html: string) => after(html, '</p>', after(html, '<footer')),
}
const SHORT_PAGES: { path: string; width: number; height: number; cuts: (keyof typeof FOOTER_CUTS)[] }[] = [
  {
    path: '/design/frame',
    width: 412,
    height: 839,
    cuts: ['at the start of the footer', 'after the name in the footer'],
  },
  { path: '/design/frame', width: 1440, height: 900, cuts: ['at the start of the footer'] },
  // Here all of it fits, the footer included.
  {
    path: '/design/frame',
    width: 1440,
    height: 1300,
    cuts: ['at the start of the footer', 'after the name in the footer'],
  },
  {
    path: '/no-such-page',
    width: 412,
    height: 839,
    cuts: ['before the footer', 'at the start of the footer', 'after the name in the footer'],
  },
  { path: '/no-such-page', width: 1440, height: 900, cuts: ['at the start of the footer'] },
]

for (const { path, width, height, cuts } of SHORT_PAGES) {
  for (const where of cuts) {
    test(`${path} cut ${where} does not jump at ${width} by ${height}`, async ({ page, baseURL }) => {
      const site = await inTwoParts(page, baseURL!, path, FOOTER_CUTS[where])
      try {
        await page.setViewportSize({ width, height })
        await watchShifts(page)
        await page.goto(site.address, { waitUntil: 'commit' })
        await painted(page, page.getByRole('heading', { level: 1 }))
        const footer = page.locator('footer')
        await expect(footer).toHaveCount(where === 'before the footer' ? 0 : 1)
        if (where === 'after the name in the footer') await expect(footer.locator('p')).toBeVisible()
        const part = where === 'before the footer' ? page.getByRole('heading', { level: 1 }) : footer
        const { shift, text } = await shiftWithRest(page, site.sendRest, part)

        // What makes it a short page: without any stretching the footer would begin on the first screen.
        const above = await page.evaluate(() => {
          const main = document.querySelector('main')!
          main.style.cssText = 'flex: none; min-height: 0'
          return main.getBoundingClientRect().bottom + window.scrollY
        })
        expect(above, 'the contents are shorter than the screen').toBeLessThan(height)
        expect(shift, text).toBeLessThan(LIMIT)
      } finally {
        site.close()
      }
    })
  }
}
