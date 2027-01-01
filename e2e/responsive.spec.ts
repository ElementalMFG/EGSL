import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoSidewaysScroll } from './support/layout'
import { openOverlay, OVERLAYS } from './support/overlays'
import { PAGES } from './support/pages'
import { visit } from './support/visit'

// Nothing is cut off, overlaps or scrolls sideways: at every width, at 200% zoom, with wider text spacing,
// with long words and in forced colours (T028; FR-014, SC-004, User Story 3 scenario 4, edge cases).
// The rows of the header are in shell.spec.ts.

test.use({ contextOptions: { reducedMotion: 'reduce' } })

const WIDTHS = [1920, 1440, 1279, 1024, 768, 360, 320].map((width) => ({ width, height: 900 }))

/** Zooming to 200% halves the window: these are 2560, 1440, 1280 and 640 pixels wide. */
const ZOOMED = [
  { width: 1280, height: 720 },
  { width: 720, height: 450 },
  { width: 640, height: 360 },
  { width: 320, height: 256 },
]
const at = ({ width, height }: { width: number; height: number }) => `${width} by ${height}`

/** Every piece of text and every control that is cut off or lies on another one, inside `root`. */
const layoutFaults = (root: Locator): Promise<string[]> =>
  root.evaluate((area) => {
    interface Piece {
      name: string
      element: Element
      box: DOMRect
      /** The innermost area that scrolls around it, if any. */
      list: Element | undefined
      /** Its box without what is scrolled out of sight. */
      seen: DOMRect
    }
    const faults = new Set<string>()
    const SCROLLS = /auto|scroll/
    const CUTS = /hidden|clip/

    /** Where a box stands, and how much of it the areas that scroll leave to be seen, from `from` outwards. */
    const place = (box: DOMRect, from: Element | null): Pick<Piece, 'box' | 'list' | 'seen'> => {
      let list: Element | undefined
      let { left, top, right, bottom } = box
      for (let part = from; part && part !== document.body; part = part.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(part)
        if (!SCROLLS.test(overflowX) && !SCROLLS.test(overflowY)) continue
        list ??= part
        const outer = part.getBoundingClientRect()
        const [x, y] = [outer.left + part.clientLeft, outer.top + part.clientTop]
        ;[left, right] = [Math.max(left, x), Math.min(right, x + part.clientWidth)]
        ;[top, bottom] = [Math.max(top, y), Math.min(bottom, y + part.clientHeight)]
      }
      return { box, list, seen: new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top)) }
    }

    /** Shown to the eye: not left out, not clipped away for screen readers only. */
    const shown = (element: Element) => {
      if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false
      for (let part: Element | null = element; part; part = part.parentElement) {
        const { clipPath, position, overflow } = getComputedStyle(part)
        const { width, height } = part.getBoundingClientRect()
        if (position === 'absolute' && overflow !== 'visible') {
          if (clipPath !== 'none' || (width <= 1 && height <= 1)) return false
        }
      }
      return true
    }
    const nameOf = (element: Element) =>
      `"${(element.getAttribute('aria-label') ?? element.textContent).trim().slice(0, 40) || element.id}"`

    /** Nothing that a visitor cannot scroll to hides a part of it. */
    const checkCut = ({ name, box }: Piece, from: Element | null, slack: number) => {
      let [seenX, seenY] = [false, false]
      for (let part = from; part && part !== document.body; part = part.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(part)
        const outer = part.getBoundingClientRect()
        const left = outer.left + part.clientLeft
        const top = outer.top + part.clientTop
        const sideways = box.left < left - 1 || box.right > left + part.clientWidth + 1
        const upright = box.top + slack < top - 1 || box.bottom - slack > top + part.clientHeight + 1
        if (SCROLLS.test(overflowX)) seenX = true
        if (SCROLLS.test(overflowY)) seenY = true
        if ((!seenX && CUTS.test(overflowX) && sideways) || (!seenY && CUTS.test(overflowY) && upright)) {
          faults.add(
            `${name} is cut off by <${part.tagName.toLowerCase()} class="${part.className.slice(0, 40)}">`,
          )
          return
        }
      }
      if (!seenX && (box.left < -1 || box.right > window.innerWidth + 1)) {
        faults.add(`${name} sticks out of the window`)
      }
    }

    const texts: Piece[] = []
    const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode
      const element = node.parentElement
      if (!element || !node.nodeValue?.trim() || element.closest('script, style, noscript')) continue
      if (!shown(element)) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const box of range.getClientRects()) {
        if (box.width <= 1) continue
        texts.push({ name: `"${node.nodeValue.trim().slice(0, 40)}"`, element, ...place(box, element) })
      }
    }
    for (const text of texts) {
      // The box of a line is higher than its letters.
      checkCut(text, text.element, text.box.height / 4)
      const frame = text.element.closest('button, a, [data-slot="badge"], [role="tab"]')
      if (!frame || Number.parseFloat(getComputedStyle(frame).borderTopWidth) === 0) continue
      const { left, right, top, bottom } = frame.getBoundingClientRect()
      const { box } = text
      const slack = box.height / 4
      if (
        box.left < left - 1 ||
        box.right > right + 1 ||
        box.top + slack < top ||
        box.bottom - slack > bottom
      ) {
        faults.add(`${text.name} sticks out of its button`)
      }
    }

    const controls = [
      ...area.querySelectorAll(
        'a, button, input, textarea, [role="checkbox"], [role="radio"], [role="combobox"]',
      ),
    ]
      .filter((element) => shown(element) && !element.closest('[aria-hidden="true"]'))
      .map((element) => ({
        name: nameOf(element),
        element,
        ...place(element.getBoundingClientRect(), element.parentElement),
      }))
    for (const control of controls) checkCut(control, control.element.parentElement, 0)

    /** Whether two boxes share more than a hairline. */
    const overlap = (a: DOMRect, b: DOMRect, slack: number) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2 + slack
    /** A halo is a hidden copy of a title: the same words, and exactly under or over them. */
    const isCopy = (a: Piece, b: Piece) =>
      [a, b].some(({ element }) => element.closest('[aria-hidden="true"]')) &&
      a.element.textContent === b.element.textContent &&
      (['left', 'top', 'right', 'bottom'] as const).every((side) => Math.abs(a.box[side] - b.box[side]) < 1)
    const compare = (pieces: Piece[], slack: (a: Piece, b: Piece) => number) => {
      pieces.forEach((a, i) => {
        for (const b of pieces.slice(i + 1)) {
          if (a.element.contains(b.element) || b.element.contains(a.element)) continue
          if (isCopy(a, b)) continue
          // Two in the same list can both be scrolled to, so there the whole of them counts.
          const part = a.list === b.list ? 'box' : 'seen'
          if (overlap(a[part], b[part], slack(a, b))) faults.add(`${a.name} lies on ${b.name}`)
        }
      })
    }
    compare(texts, (a, b) => (a.box.height + b.box.height) / 4)
    // A button in the wider padding of a field, such as the eye of a password, covers nothing that is typed.
    const typedIn = ({ element, box }: Piece) => {
      if (!(element instanceof HTMLInputElement)) return box
      const { paddingLeft, paddingRight } = getComputedStyle(element)
      const kept = parseFloat(paddingRight)
      return kept > parseFloat(paddingLeft)
        ? new DOMRect(box.left, box.top, box.width - kept, box.height)
        : box
    }
    compare(
      controls.map((control) => ({ ...control, ...place(typedIn(control), control.element.parentElement) })),
      () => 0,
    )
    return [...faults]
  })

/** Ordinary words that are broken in the middle. A hyphen, dot or slash is a fair place for a break. */
const brokenWords = (page: Page): Promise<string[]> =>
  page.locator('body').evaluate((body) => {
    const broken = new Set<string>()
    const texts = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const text = texts.currentNode as Text
      const parent = text.parentElement!
      if (!parent.checkVisibility() || parent.closest('script, style')) continue
      // Words for screen readers only sit in a box of one pixel.
      if (parent.getBoundingClientRect().width <= 1 || getComputedStyle(parent).hyphens === 'auto') continue
      for (const word of text.data.matchAll(/[\p{L}\p{N}]+/gu)) {
        const range = document.createRange()
        range.setStart(text, word.index)
        range.setEnd(text, word.index + word[0].length)
        const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top)))
        if (lines.size > 1) broken.add(word[0])
      }
    }
    return [...broken]
  })

async function expectFits(page: Page, how: string) {
  await expectNoSidewaysScroll(page)
  expect.soft(await layoutFaults(page.locator('body')), how).toEqual([])
}

test('the check itself: only a hidden copy exactly under the same words is no overlap', async ({ page }) => {
  await visit(page, '/')
  /** The faults with a second text over the tagline: hidden or not, moved, and with these words or its own. */
  const planted = (hidden: boolean, moved: number, words?: string) =>
    page.locator('main').evaluate(
      (main, { hidden, moved, words }) => {
        document.querySelector('#planted')?.remove()
        const tagline = main.querySelector<HTMLElement>(':has(> h1) + p')!
        const copy = tagline.cloneNode(true) as HTMLElement
        copy.id = 'planted'
        if (words) copy.textContent = words
        if (hidden) copy.setAttribute('aria-hidden', 'true')
        const hero = tagline.closest('section')!
        const { left, top, width } = tagline.getBoundingClientRect()
        const from = hero.getBoundingClientRect()
        copy.style.cssText = `position: absolute; margin: 0; left: ${left - from.left + moved}px;
          top: ${top - from.top}px; width: ${width}px`
        hero.append(copy)
      },
      { hidden, moved, words },
    )
  const faults = () => layoutFaults(page.locator('body'))
  const OVERLAP = expect.stringContaining(' lies on ')
  expect(await faults()).toEqual([])
  await planted(true, 0)
  expect(await faults(), 'a halo').toEqual([])
  await planted(false, 0)
  expect(await faults(), 'the same words, read out twice').toContainEqual(OVERLAP)
  await planted(true, 12)
  expect(await faults(), 'a copy that has slipped').toContainEqual(OVERLAP)
  await planted(true, 0, 'Sample words over the tagline')
  expect(await faults(), 'other words').toContainEqual(OVERLAP)
})

test('the check itself: what is scrolled out of sight lies on nothing, and what can be seen does', async ({
  page,
}) => {
  await visit(page, '/')
  /** The faults of a list, 100 pixels high, with a button below it. One of its items or the button can move up. */
  const faults = async (moved: { item?: number; below?: number }) => {
    const root = page.locator('main')
    await root.evaluate((main, { item = 0, below = 0 }) => {
      const items = [0, 1, 2, 3].map(
        (i) =>
          `<button style="display: block; position: relative; height: 40px; top: ${i === 3 ? -item : 0}px">Item ${i}</button>`,
      )
      main.innerHTML = `<div style="height: 100px; overflow-y: auto">${items.join('')}</div>
        <button style="position: relative; height: 40px; top: ${-below}px">Below</button>`
    }, moved)
    return layoutFaults(root)
  }
  // Item 2 is half hidden, and item 3 would stand on the button.
  expect(await faults({})).toEqual([])
  expect(await faults({ item: 20 }), 'inside the list, out of sight').toEqual(['"Item 2" lies on "Item 3"'])
  expect(await faults({ below: 15 }), 'on the list').toEqual(['"Item 2" lies on "Below"'])
})

test('the check itself: a button in a field lies on it only where somebody types', async ({ page }) => {
  await visit(page, '/')
  const faults = async (padding: number) => {
    const root = page.locator('main')
    await root.evaluate((main, padding) => {
      main.innerHTML = `<div style="position: relative; width: 200px">
        <input id="field" style="box-sizing: border-box; width: 200px; height: 44px; padding: 0 ${padding}px 0 12px">
        <button style="position: absolute; right: 0; top: 0; width: 44px; height: 44px">Eye</button></div>`
    }, padding)
    return layoutFaults(root)
  }
  expect(await faults(48)).toEqual([])
  expect(await faults(30), 'the last letters are under it').toEqual(['"field" lies on "Eye"'])
  expect(await faults(12), 'no room was made').toEqual(['"field" lies on "Eye"'])
})

for (const { path } of PAGES) {
  test(`${path} shows everything at every width and at 200% zoom`, async ({ page }) => {
    await visit(page, path)
    for (const size of [...WIDTHS, ...ZOOMED]) {
      await page.setViewportSize(size)
      await expectFits(page, at(size))
      expect.soft(await brokenWords(page), `${at(size)}: broken words`).toEqual([])
    }
  })

  test(`${path} shows everything with wider text spacing`, async ({ page }) => {
    await visit(page, path)
    // The amounts of WCAG 1.4.12.
    await page.addStyleTag({
      content: `* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important }
        p { margin-bottom: 2em !important }`,
    })
    // At 476 the buttons of a card just fit beside its title.
    for (const width of [1440, 768, 476, 360, 320]) {
      await page.setViewportSize({ width, height: 900 })
      await expectFits(page, `${width} pixels wide`)
      expect.soft(await brokenWords(page), `${width} pixels wide: broken words`).toEqual([])
    }
  })

  test(`${path} wraps long words`, async ({ page }) => {
    await visit(page, path)
    const changed = await page.locator('main').evaluate((main) => {
      const places = [
        ...main.querySelectorAll(
          'h1, h1 > span, h2, h3, p, label, legend, li > span, [data-slot="card-title"]',
        ),
        // The copies behind a title change with it.
        ...main.querySelectorAll(':has(> h1) > [aria-hidden="true"] > span'),
      ].filter((element) => element.childElementCount === 0 && element.textContent.trim() !== '')
      // Without a hyphen or a dot, where the browser would break it by itself.
      for (const place of places) place.textContent += ' Loudspeakermanagementsystemcontroller'
      return { all: places.length, titles: places.filter((place) => place.closest('h1')).length }
    })
    expect(changed.all).toBeGreaterThan(0)
    expect(changed.titles, 'the title is one of them').toBeGreaterThan(0)
    for (const width of [1440, 768, 360, 320]) {
      await page.setViewportSize({ width, height: 900 })
      await expectFits(page, `${width} pixels wide`)
    }
  })
}

for (const overlay of OVERLAYS) {
  test(`${overlay.name} shows everything and can be reached at 200% zoom`, async ({ page }) => {
    // The wide menu is there only from 1280 pixels up.
    const wide = overlay.name === 'the header drop-down'
    for (const size of ZOOMED.filter(({ width }) => width >= 1280 === wide)) {
      await openOverlay(page, overlay, size)
      const open = overlay.find(page)
      await expectNoSidewaysScroll(page)
      expect.soft(await layoutFaults(open), at(size)).toEqual([])
      const box = await open.boundingBox()
      if (!box) throw new Error(`${overlay.name} is not shown`)
      expect.soft(box.x, `${at(size)}: left edge`).toBeGreaterThanOrEqual(0)
      // A drop-down moves with the page, so what sticks out above can be scrolled to.
      if (overlay.kind !== 'drop-down') expect.soft(box.y, `${at(size)}: top edge`).toBeGreaterThanOrEqual(0)
      expect.soft(box.x + box.width, `${at(size)}: right edge`).toBeLessThanOrEqual(size.width)
      const inside = open.locator('a, button, input, [role="option"]:not([data-disabled])')
      for (const control of await inside.all()) {
        await control.scrollIntoViewIfNeeded()
        await expect.soft(control, `${at(size)}: ${control}`).toBeInViewport({ ratio: 0.99 })
      }
    }
  })
}

test.describe('in forced colours', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce', forcedColors: 'active' } })

  for (const { path } of PAGES) {
    test(`${path} shows everything, and headings keep a colour`, async ({ page }) => {
      await visit(page, path)
      await expectFits(page, 'forced colours')

      const unreadable = await page.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .filter(
            (element) =>
              element.checkVisibility() && [...element.childNodes].some((node) => node.nodeValue?.trim()),
          )
          .filter((element) => /^rgba.*, 0\)$/.test(getComputedStyle(element).webkitTextFillColor))
          .map((element) => element.textContent.trim().slice(0, 40)),
      )
      // Heading letters are a cut-out of a gradient, which this mode takes away.
      expect(unreadable, 'text that would be invisible').toEqual([])
    })
  }

  /** What marks a control apart from its words, its own layers and the drawing inside it included. */
  const look = (element: Locator) =>
    element.evaluate((node) =>
      [node, ...node.querySelectorAll('span:not(.sr-only), svg')].flatMap((part) =>
        [undefined, '::before', '::after'].map((layer) => {
          const style = getComputedStyle(part, layer)
          if (layer && style.content === 'none') return ''
          if (style.display === 'none' || style.visibility === 'hidden') return ''
          return [
            part.tagName,
            style.color,
            style.backgroundColor,
            style.borderTopStyle,
            style.borderTopWidth,
            style.borderTopColor,
            style.borderBottomWidth,
            style.borderBottomColor,
            style.textDecorationLine,
            style.fontWeight,
            style.opacity,
          ].join(' ')
        }),
      ),
    )

  const PAIRS: { what: string; on: (page: Page) => Locator; off: (page: Page) => Locator }[] = [
    {
      what: 'a toggle',
      on: (page) => page.getByRole('group', { name: 'Sample view' }).getByRole('button', { name: 'Grid' }),
      off: (page) => page.getByRole('group', { name: 'Sample view' }).getByRole('button', { name: 'List' }),
    },
    ...['Sample tabs, default', 'Sample tabs, line'].map((name) => ({
      what: `a tab of "${name}"`,
      on: (page: Page) => page.getByRole('tablist', { name }).getByRole('tab', { name: 'First' }),
      off: (page: Page) => page.getByRole('tablist', { name }).getByRole('tab', { name: 'Second' }),
    })),
    {
      what: 'a checkbox',
      on: (page) => page.getByRole('checkbox', { name: 'Chosen', exact: true }),
      off: (page) => page.getByRole('checkbox', { name: 'Not chosen' }),
    },
    {
      what: 'a radio button',
      on: (page) =>
        page.getByRole('radiogroup', { name: 'Radio buttons' }).first().getByRole('radio').first(),
      off: (page) =>
        page.getByRole('radiogroup', { name: 'Radio buttons' }).first().getByRole('radio').nth(1),
    },
  ]
  for (const { what, on, off } of PAIRS) {
    test(`${what} still shows whether it is chosen`, async ({ page }) => {
      await visit(page, '/design')
      expect(await look(on(page))).not.toEqual(await look(off(page)))
    })
  }

  test('the menu still shows the current section', async ({ page }) => {
    const services = page
      .getByRole('banner')
      .getByRole('navigation')
      .getByRole('button', { name: 'Services' })
    await visit(page, '/design/frame', { width: 1440, height: 900 })
    const plain = await look(services)
    // The page does not exist yet. Next.js follows the address bar, so the menu sees it.
    await page.evaluate(() => window.history.pushState(null, '', '/services'))
    await expect.poll(() => look(services)).not.toEqual(plain)
  })

  test('buttons and fields still have an edge, and the focus still shows', async ({ page }) => {
    await visit(page, '/design')
    const edgeless = await page
      .getByRole('region', { name: 'Buttons', exact: true })
      .getByRole('button')
      .or(page.getByRole('region', { name: 'Form fields' }).locator('input:not([aria-hidden]), textarea'))
      .or(page.getByRole('region', { name: 'Form fields' }).getByRole('combobox'))
      .evaluateAll((elements) =>
        elements
          .filter((element) => {
            const { borderTopStyle, borderTopWidth, borderTopColor, textDecorationLine } =
              getComputedStyle(element)
            const drawn =
              borderTopStyle !== 'none' &&
              Number.parseFloat(borderTopWidth) >= 1 &&
              !/^rgba.*, 0\)$/.test(borderTopColor)
            return !drawn && textDecorationLine === 'none'
          })
          .map((element) => element.outerHTML.slice(0, 80)),
      )
    expect(edgeless).toEqual([])

    await page.keyboard.press('Tab')
    const ring = await page.evaluate(() => {
      const { outlineStyle, outlineWidth } = getComputedStyle(document.activeElement ?? document.body)
      return { outlineStyle, outlineWidth }
    })
    expect(ring).toEqual({ outlineStyle: 'solid', outlineWidth: '2px' })
  })
})
