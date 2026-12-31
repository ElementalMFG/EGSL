import { expect, test, type Locator, type Page } from '@playwright/test'
import { openOverlay, OVERLAYS, type Overlay } from './support/overlays'
import { PAGES } from './support/pages'
import { settled, visit } from './support/visit'

// Every page with the Tab key alone, in all three engines (T027; User Story 3 scenario 2, SC-006).
// Already covered elsewhere: Escape and the focus trap of the phone menu and drop-down (shell.spec.ts), the
// arrow keys in tabs and toggles (components.spec.ts), the colour of the ring (look.spec.ts).

test.use({ contextOptions: { reducedMotion: 'reduce' } })

// Low windows, so that nearly every step scrolls and the sticky header has a chance to cover something.
const SIZES = [
  { width: 1440, height: 420 },
  { width: 390, height: 420 },
]

/** The reference page of single blocks stands in no frame, so it has no skip link and no header. */
const FRAMELESS = ['/design']
const FRAMED = PAGES.filter(({ path }) => !FRAMELESS.includes(path))

interface Stop {
  /** Its place among everything the Tab key should reach, in the order of the document; -1 if none. */
  index: number
  name: string
  area: string
  faults: string[]
}

/** Something the Tab key should reach, where it stands on the page before anything has scrolled. */
interface Target {
  name: string
  area: string
  box: { top: number; bottom: number; left: number; right: number }
}

/** Numbers everything the Tab key should reach, and returns the names of it and of what it cannot reach. */
const numberStops = (page: Page): Promise<{ targets: Target[]; unreachable: string[] }> =>
  page.evaluate(() => {
    const nameOf = (element: Element) =>
      (
        element.getAttribute('aria-label') ||
        element.textContent.trim() ||
        document.querySelector(`label[for="${element.id}"]`)?.textContent ||
        element.outerHTML
      ).slice(0, 60)
    const usable = [
      ...document.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, summary, [tabindex], [role="checkbox"], [role="radio"], [role="tab"], [role="combobox"], [role="switch"]',
      ),
    ].filter(
      (element) =>
        element.checkVisibility({ visibilityProperty: true }) &&
        !element.closest('[aria-hidden="true"], [inert]') &&
        !element.matches(':disabled, [aria-disabled="true"], [data-disabled]'),
    )
    const stops = usable.filter((element) => element.tabIndex >= 0)
    stops.forEach((element, i) => element.setAttribute('data-stop', String(i)))
    return {
      targets: stops.map((element) => {
        const { top, bottom, left, right } = element.getBoundingClientRect()
        return {
          name: nameOf(element),
          area: element.closest('header, main, footer')?.tagName.toLowerCase() ?? 'page',
          box: { top, bottom, left, right },
        }
      }),
      // Inside these the arrow keys move, and only one member is a stop.
      unreachable: usable
        .filter((element) => element.tabIndex < 0 && element.matches('a, button, input, select, textarea'))
        .filter((element) => !element.closest('[role="radiogroup"], [role="tablist"], [role="group"]'))
        .map(nameOf),
    }
  })

/** Where the focus is and what is wrong with how it shows. Null when it has left the page. */
async function currentStop(page: Page): Promise<Stop | null> {
  let stop = await readStop(page)
  if (page.context().browser()?.browserType().name() !== 'webkit') return stop
  // Safari scrolls a moment after it moves the focus.
  for (let i = 0; i < 10 && stop && stop.faults.length > 0; i++) {
    await page.waitForTimeout(150)
    stop = await readStop(page)
  }
  if (!stop || stop.faults.length === 0) return stop
  // On a busy machine it now and then forgets to. Then the test asks for the same scroll, which stops at
  // the same places, so whatever the page does wrong still shows.
  await page.evaluate(() => document.activeElement?.scrollIntoView({ block: 'nearest' }))
  return readStop(page)
}

const readStop = (page: Page): Promise<Stop | null> =>
  page.evaluate(() => {
    const element = document.activeElement
    if (!(element instanceof HTMLElement) || element.matches('body, html')) return null
    const box = element.getBoundingClientRect()
    const style = getComputedStyle(element)
    const faults: string[] = []

    const width = Number.parseFloat(style.outlineWidth)
    if (style.outlineStyle === 'none' || width < 2) faults.push('has no focus ring')

    // The ring needs room inside everything that cuts off what sticks out.
    const reach = Number.parseFloat(style.outlineOffset) + width
    const ring = {
      top: box.top - reach,
      bottom: box.bottom + reach,
      left: box.left - reach,
      right: box.right + reach,
    }
    const cut = (by: string, limit: typeof ring) => {
      // Half a pixel of rounding.
      const sides = (['top', 'left', 'bottom', 'right'] as const).filter((side) =>
        side === 'top' || side === 'left' ? ring[side] < limit[side] - 0.5 : ring[side] > limit[side] + 0.5,
      )
      if (sides.length > 0) faults.push(`its ring is cut off by ${by}: ${sides.join(', ')}`)
    }
    // Browsers scroll a stop just into the window, where its ring may lose its lowest or highest line.
    cut('the window', { top: -Infinity, bottom: Infinity, left: 0, right: window.innerWidth })
    // Firefox and Safari leave a stop where it is when a part of it shows already.
    const shown = Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0)
    if (shown < Math.min(box.height, 8) - 0.5) faults.push('is outside the window')
    for (let part = element.parentElement; part && part !== document.body; part = part.parentElement) {
      const { overflow, overflowY } = getComputedStyle(part)
      if (overflow === 'visible') continue
      const { left, top } = part.getBoundingClientRect()
      const inner = { left: left + part.clientLeft, top: top + part.clientTop }
      const limit = { ...inner, right: inner.left + part.clientWidth, bottom: inner.top + part.clientHeight }
      const place = `<${part.tagName.toLowerCase()} data-slot="${part.dataset.slot}">`
      // A panel that scrolls, such as a long phone menu, is treated as the window is.
      if (/auto|scroll/.test(overflowY) && part.scrollHeight > part.clientHeight) {
        const inside = Math.min(box.bottom, limit.bottom) - Math.max(box.top, limit.top)
        if (inside < Math.min(box.height, 8) - 0.5) faults.push(`is outside ${place}`)
        cut(place, { ...limit, top: -Infinity, bottom: Infinity })
      } else {
        cut(place, limit)
      }
    }

    const header = document.querySelector('body > header')
    const line = header?.getBoundingClientRect().bottom ?? 0
    // The skip link lies over the header.
    if (header && !header.contains(element) && style.position !== 'fixed' && box.top < line - 0.5) {
      faults.push(`${Math.round(line - box.top)} pixels of it are behind the header`)
    }
    const over = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2)
    if (over && !element.contains(over) && !over.contains(element)) {
      faults.push(`<${over.tagName.toLowerCase()}> lies on top of it`)
    }

    return {
      index: Number(element.dataset.stop ?? -1),
      name: (element.getAttribute('aria-label') || element.textContent.trim() || element.id).slice(0, 60),
      area: element.closest('header, main, footer')?.tagName.toLowerCase() ?? 'page',
      faults,
    }
  })

/** Presses the key until the focus leaves the page or comes back to where it has been. */
async function walk(page: Page, key: string, most: number, first?: Stop | null): Promise<Stop[]> {
  const stops = first ? [first] : []
  // A few more than there are: Firefox also stops at some scrolling frames.
  while (stops.length < most + 20) {
    await page.keyboard.press(key)
    const stop = await currentStop(page)
    if (!stop || stops.some(({ index, name }) => index === stop.index && name === stop.name)) return stops
    stops.push(stop)
  }
  return stops
}

const faultsOf = (stops: Stop[]) =>
  stops.flatMap(({ area, name, faults }) => faults.map((fault) => `${area}, "${name}": ${fault}`))

/** The next stop is never straight above the last one, or to its left on the same line. */
const jumpsBack = (stops: Target[]) =>
  stops.flatMap((stop, i) => {
    const last = stops[i - 1]
    if (!last || last.area !== stop.area) return []
    const [from, to] = [last.box, stop.box]
    const sameColumn = to.left < from.right - 1 && from.left < to.right - 1
    const sameLine = to.top < from.bottom - 1 && from.top < to.bottom - 1
    const back = (sameColumn && to.bottom <= from.top + 1) || (sameLine && to.right <= from.left + 1)
    return back ? [`from "${last.name}" back to "${stop.name}"`] : []
  })

for (const { path } of PAGES) {
  for (const size of SIZES) {
    test(`${path} at ${size.width} pixels: Tab reaches everything in order, and its focus shows`, async ({
      page,
    }) => {
      test.setTimeout(60_000)
      await visit(page, path, size)
      const { targets, unreachable } = await numberStops(page)
      const expected = targets.map(({ name }) => name)
      expect(expected.length).toBeGreaterThan(0)
      expect.soft(unreachable, 'what the keyboard cannot reach').toEqual([])

      const down = await walk(page, 'Tab', expected.length)
      const reached = down.flatMap(({ index }) => targets[index] ?? [])
      expect.soft(reached.map(({ name }) => name)).toEqual(expected)
      expect.soft(jumpsBack(reached), 'jumps against the reading order').toEqual([])
      expect.soft(faultsOf(down), 'on the way down').toEqual([])

      // On the way up the page scrolls the other way, and the header is where the next stop appears.
      await page.locator(`[data-stop="${expected.length - 1}"]`).focus()
      const up = await walk(page, 'Shift+Tab', expected.length, await currentStop(page))
      expect
        .soft(up.filter(({ index }) => index >= 0).map(({ index }) => expected[index]))
        .toEqual(expected.toReversed())
      expect.soft(faultsOf(up.slice(1)), 'on the way up').toEqual([])
    })
  }
}

test.describe('"Skip to main content"', () => {
  for (const { path } of FRAMED) {
    test(`${path}: is the first stop, shows itself and leads past the header`, async ({ page }) => {
      await visit(page, path)
      const link = page.getByRole('link', { name: 'Skip to main content' })
      await page.keyboard.press('Tab')
      await expect(link).toBeFocused()
      await expect(link).toBeInViewport({ ratio: 1 })
      const box = await link.boundingBox()
      expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(24)
      expect((await currentStop(page))?.faults).toEqual([])

      await page.keyboard.press('Enter')
      await expect(page.getByRole('main')).toBeFocused()
      await expect(page.getByRole('heading', { level: 1 })).toBeInViewport()

      await page.keyboard.press('Tab')
      const next = await page.evaluate(() => {
        const main = document.querySelector('main')
        const place = document.activeElement?.compareDocumentPosition(main ?? document.body) ?? 0
        return { inHeader: document.activeElement?.closest('header') !== null, after: (place & 2) !== 0 }
      })
      expect(next).toEqual({ inHeader: false, after: true })
    })
  }
})

/** Presses Tab until the focus is there, as a keyboard user does. */
async function tabTo(page: Page, target: Locator, most = 150) {
  for (let i = 0; i < most; i++) {
    if (await target.evaluate((element) => element === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  throw new Error(`Tab never reaches ${target}`)
}

const overlay = (name: string): Overlay => {
  const found = OVERLAYS.find((one) => one.name === name)
  if (!found) throw new Error(`there is no overlay ${name}`)
  return found
}

test.describe('the menus and the footer', () => {
  const dropDown = overlay('the header drop-down')

  test('Tab goes through the drop-down and on to the next section, and back', async ({ page }) => {
    await visit(page, dropDown.path, dropDown.size)
    const services = dropDown.trigger(page)
    await tabTo(page, services)
    await page.keyboard.press('Enter')
    await expect(dropDown.find(page)).toBeVisible()

    const links = dropDown.find(page).getByRole('link')
    const count = await links.count()
    expect(count).toBeGreaterThan(1)
    for (let i = 0; i < count; i++) {
      await page.keyboard.press('Tab')
      await expect(links.nth(i)).toBeFocused()
      expect((await currentStop(page))?.faults, `entry ${i + 1}`).toEqual([])
    }
    await page.keyboard.press('Tab')
    await expect(page.getByRole('banner').getByRole('button', { name: 'About' })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.textContent))
      .toMatch(/^Services|^Production/)
  })

  test('Enter on an entry of the drop-down opens its page', async ({ page }) => {
    await visit(page, dropDown.path, dropDown.size)
    await tabTo(page, dropDown.trigger(page))
    await page.keyboard.press('Enter')
    await tabTo(page, dropDown.find(page).getByRole('link', { name: 'Domes' }), 10)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/services/domes')
  })

  test('the phone menu opens, shows each stop and opens a page', async ({ page }) => {
    const menu = overlay('the phone menu of /design/frame')
    await visit(page, menu.path, menu.size)
    await tabTo(page, menu.trigger(page))
    await page.keyboard.press('Enter')
    await expect(menu.find(page)).toBeVisible()
    const links = await menu.find(page).getByRole('link').all()
    expect(links.length).toBeGreaterThan(1)
    for (const link of links) {
      await tabTo(page, link, 3)
      expect((await currentStop(page))?.faults, `${link}`).toEqual([])
    }
    // The last one is Contact.
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/contact')
  })

  test('Enter on a footer link opens its page', async ({ page }) => {
    await visit(page, '/')
    const footer = page.getByRole('contentinfo')
    await tabTo(page, footer.getByRole('link', { name: 'Contact', exact: true }))
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/contact')
  })
})

test.describe('what opens on the reference page', () => {
  for (const one of OVERLAYS.filter(({ path, kind }) => path === '/design' && kind === 'dialog')) {
    test(`${one.name} keeps the focus inside, and Escape gives it back`, async ({ page }) => {
      await visit(page, one.path)
      await one.trigger(page).focus()
      await page.keyboard.press('Enter')
      await expect(one.find(page)).toBeVisible()
      await settled(page)
      const inside = () => one.find(page).evaluate((element) => element.contains(document.activeElement))
      await expect.poll(inside).toBe(true)
      const stops = await one.find(page).locator('a, button, input').count()
      for (const key of ['Tab', 'Shift+Tab']) {
        for (let i = 0; i < stops + 2; i++) {
          await page.keyboard.press(key)
          await expect.poll(inside, `${key} number ${i + 1}`).toBe(true)
          expect((await currentStop(page))?.faults, `${key} number ${i + 1}`).toEqual([])
        }
      }
      await page.keyboard.press('Escape')
      await expect(one.find(page)).toBeHidden()
      await expect(one.trigger(page)).toBeFocused()
    })
  }

  test('the list opens, moves with the arrow keys and gives the focus back', async ({ page }) => {
    const list = overlay('the list of a select')
    await visit(page, list.path)
    const field = list.trigger(page)
    await field.focus()
    await page.keyboard.press('Enter')
    await expect(list.find(page)).toBeVisible()
    const option = (name: string) => list.find(page).getByRole('option', { name })
    await expect(option('First sample choice')).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(option('Second sample choice')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(list.find(page)).toBeHidden()
    await expect(field).toBeFocused()
    await expect(field).toContainText('Second sample choice')

    await page.keyboard.press('Enter')
    await expect(list.find(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(list.find(page)).toBeHidden()
    await expect(field).toBeFocused()
  })

  test('F6 leads to a toast, whose button closes it, and the focus comes back', async ({ page }) => {
    const toast = overlay('the toast: with an action')
    await openOverlay(page, toast)
    await toast.trigger(page).focus()
    await page.keyboard.press('F6')
    await expect
      .poll(() =>
        page.evaluate(() => document.activeElement?.closest('[data-slot="toast-viewport"]') !== null),
      )
      .toBe(true)
    await tabTo(page, toast.find(page).getByRole('button', { name: 'Undo' }), 5)
    expect((await currentStop(page))?.faults).toEqual([])
    await page.keyboard.press('Enter')
    await expect(toast.find(page)).toBeHidden()
    await expect(toast.trigger(page)).toBeFocused()
  })
})
