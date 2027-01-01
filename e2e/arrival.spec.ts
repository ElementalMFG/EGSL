import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test } from '@playwright/test'

// Nothing jumps while the home page arrives in pieces, as it does on a slow network (SC-005). The speed test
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
  { where: 'before the title', at: (html: string) => html.indexOf('<h1') },
  { where: 'after the title', at: (html: string) => html.indexOf('</h1>') + '</h1>'.length },
]

declare global {
  interface Window {
    shifted: number
  }
}

/** The site, with its home page in two parts. The second one waits for `sendRest`. */
async function inTwoParts(site: string, cut: (html: string) => number) {
  const html = await (await fetch(site)).text()
  const at = cut(html)
  if (!html.includes('<h1') || !html.includes('</h1>')) throw new Error('the page has no title')
  const rest = Promise.withResolvers<void>()
  const server = createServer(async (request, response) => {
    if (request.url === '/') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      response.write(html.slice(0, at))
      await rest.promise
      response.end(html.slice(at))
      return
    }
    const answer = await fetch(new URL(request.url ?? '', site))
    response.writeHead(answer.status, { 'content-type': answer.headers.get('content-type') ?? '' })
    response.end(Buffer.from(await answer.arrayBuffer()))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    address: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    sendRest: rest.resolve,
    close: () => {
      rest.resolve()
      server.closeAllConnections()
      server.close()
    },
  }
}

for (const size of SIZES) {
  for (const { where, at } of CUTS) {
    test(`the home page cut ${where} does not jump at ${size.width} by ${size.height}`, async ({
      page,
      baseURL,
      isMobile,
    }, info) => {
      test.skip(isMobile, 'the sizes are set here')
      const site = await inTwoParts(`${baseURL}/`, at)
      try {
        await page.setViewportSize(size)
        await page.addInitScript(() => {
          window.shifted = 0
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              window.shifted += (entry as PerformanceEntry & { value: number }).value
            }
          }).observe({ type: 'layout-shift', buffered: true })
        })
        const frames = () =>
          page.evaluate(
            () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
          )
        await page.goto(site.address, { waitUntil: 'commit' })

        // The end of the first part is painted, in its own typeface, and the rest is not there.
        const title = page.getByRole('heading', { level: 1 })
        const label = page.getByRole('main').getByText('Equipment Rentals', { exact: true }).first()
        const last = where === 'after the title' ? title : label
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
        await frames()
        expect(await page.evaluate(() => performance.getEntriesByName('first-contentful-paint').length)).toBe(
          1,
        )
        await expect(title).toHaveCount(where === 'after the title' ? 1 : 0)
        await expect(page.getByRole('contentinfo')).toHaveCount(0)
        const before = await last.boundingBox()

        site.sendRest()
        await page.waitForLoadState()
        await expect(page.getByRole('contentinfo')).toBeVisible()
        await frames()
        const after = await last.boundingBox()
        const shift = await page.evaluate(() => window.shifted)
        const text = `shift ${shift.toFixed(3)}, from ${before?.y.toFixed(0)} to ${after?.y.toFixed(0)}`
        info.annotations.push({ type: 'measured', description: text })
        expect(shift, text).toBeLessThan(LIMIT)
      } finally {
        site.close()
      }
    })
  }
}
