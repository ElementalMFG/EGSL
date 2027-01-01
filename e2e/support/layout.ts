import { expect, type Locator, type Page } from '@playwright/test'

/** Nothing is wider than the window, whatever the browser does with what sticks out. */
export async function expectNoSidewaysScroll(page: Page) {
  const width = page.viewportSize()?.width ?? 0
  const widest = await page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  )
  expect(widest, `the page is ${widest} pixels wide in a window of ${width}`).toBeLessThanOrEqual(width)
}

/** These stand side by side, in this order, inside the window and without overlapping. */
export async function expectOneRow(page: Page, items: Locator[]) {
  const width = page.viewportSize()?.width ?? 0
  let edge = 0
  const middles: number[] = []
  for (const item of items) {
    const box = await item.boundingBox()
    if (!box) throw new Error(`${item} is not shown`)
    // Half a pixel of rounding.
    expect(box.x, `${item} overlaps what is before it`).toBeGreaterThanOrEqual(edge - 0.5)
    edge = box.x + box.width
    middles.push(box.y + box.height / 2)
    const cut = await item.evaluate((element) => element.scrollWidth - element.clientWidth)
    if (await item.evaluate((element) => getComputedStyle(element).display !== 'inline')) {
      expect(cut, `${item} is cut off`).toBeLessThanOrEqual(1)
    }
  }
  expect(edge, 'the row is wider than the window').toBeLessThanOrEqual(width + 0.5)
  expect(Math.max(...middles) - Math.min(...middles), 'they are not on one row').toBeLessThanOrEqual(8)
}
