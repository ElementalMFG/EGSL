import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Nothing is wider than the window, whatever the browser does with what sticks out. After a change of width an open
 * menu stands at its old place for one frame, which nobody sees; what stays too wide is a fault.
 */
export async function expectNoSidewaysScroll(page: Page) {
  const width = page.viewportSize()?.width ?? 0
  await expect
    .poll(
      () => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)),
      { message: `the page is wider than its window of ${width}`, intervals: [50], timeout: 500 },
    )
    .toBeLessThanOrEqual(width)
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

/** Every piece of text and every control that is cut off or lies on another one, inside `root`. */
export const layoutFaults = (root: Locator): Promise<string[]> =>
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
