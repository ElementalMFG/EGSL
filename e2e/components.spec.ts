import { expect, test, type Locator, type Page } from '@playwright/test'
import { contrast, hue, over, type Rgb, rgb } from '../tests/design/colour'
import { CONTRACT, GRADIENTS } from '../tests/design/css'
import { expectNoSidewaysScroll } from './support/layout'
import { brightest, coloursAt } from './support/pixels'

// How the parts of the site behave on the reference page (FR-009, FR-021), and what that page must show as
// the style guide (FR-019, FR-024, FR-025; T052). What look.spec.ts already finds there is not repeated.

test.beforeEach(({ page }) => page.goto('/design'))

const colours = (control: Locator) =>
  control.evaluate((element) => {
    const { color, backgroundColor, borderColor } = getComputedStyle(element)
    return { color, backgroundColor, borderColor }
  })

test('vertical tabs say so, and Down moves between them', async ({ page }) => {
  const tabs = page.getByRole('tablist', { name: 'Sample vertical tabs' })
  await expect(tabs).toHaveAttribute('aria-orientation', 'vertical')

  await tabs.getByRole('tab', { name: 'First' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(tabs.getByRole('tab', { name: 'Second' })).toBeFocused()
})

test('Down moves between vertical toggles', async ({ page }) => {
  const toggles = page.getByRole('group', { name: 'Sample vertical toggles' })
  await toggles.getByRole('button', { name: 'Top' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(toggles.getByRole('button', { name: 'Bottom' })).toBeFocused()
})

for (const { name, find } of [
  {
    name: 'accordion question',
    find: { role: 'button', name: 'Disabled sample question' },
  },
  { name: 'checkbox', find: { role: 'checkbox', name: 'Chosen, disabled' } },
] as const) {
  test(`a disabled ${name} does not light up on hover`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'a phone has no hover')
    const control = page.getByRole(find.role, { name: find.name })
    await expect(control).toBeDisabled()
    const before = await colours(control)
    await control.hover({ force: true })
    expect(await control.evaluate((element) => element.matches(':hover'))).toBe(true)
    expect(await colours(control)).toEqual(before)
  })
}

for (const trigger of ['Open dialog', 'Open right sheet']) {
  test(`the close button of "${trigger}" is easy to tap on a phone`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the 44 pixel rule is for phones')
    await page.getByRole('button', { name: trigger }).click()
    const close = page.getByRole('dialog').getByRole('button', { name: 'Close' })
    await expect(close).toBeVisible()
    // The laid-out size: a dialog that is still growing into place measures smaller.
    const size = await close.evaluate((element: HTMLElement) => [element.offsetWidth, element.offsetHeight])
    expect(Math.min(...size)).toBeGreaterThanOrEqual(44)
  })
}

for (const width of [320, 360, 390, 640, 768]) {
  test(`every step stays inside its list at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    for (const name of ['Sample steps', 'Long sample task']) {
      const list = page.getByRole('list', { name })
      await expect(list).toBeVisible()
      const outside = await list.evaluate((element) => {
        const { left, right } = element.getBoundingClientRect()
        return (
          [...element.querySelectorAll('*')]
            .map((part) => ({ part: part.textContent, box: part.getBoundingClientRect() }))
            // What only screen readers get is one pixel wide.
            .filter(({ box }) => box.width > 1)
            .filter(({ box }) => box.left < left - 0.5 || box.right > right + 0.5)
            .map(({ part, box }) => `${part}: ${box.left} to ${box.right}, list ${left} to ${right}`)
        )
      })
      expect(outside, name).toEqual([])
    }
    await expectNoSidewaysScroll(page)
  })
}

for (const width of [320, 360, 390]) {
  test(`the current step is named on a line of its own at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const list = page.getByRole('list', { name: 'Long sample task' })
    const line = page.getByText('Step 3 of 6: Accommodations')
    await expect(line).toBeVisible()
    const [steps, name] = [(await list.boundingBox())!, (await line.boundingBox())!]
    expect(name.y).toBeGreaterThanOrEqual(steps.y + steps.height)
    expect(name.x).toBeGreaterThanOrEqual(steps.x - 0.5)
    expect(name.x + name.width).toBeLessThanOrEqual(steps.x + steps.width + 0.5)
    // Cut off or sticking out of its own box.
    expect(await line.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1)
    // Screen readers get every name from the list, and the line below it only once.
    await expect(list.getByRole('listitem')).toHaveText([
      /Dates/,
      /Equipment/,
      /Accommodations/,
      /Contact/,
      /Review/,
      /Finish/,
    ])
    await expect(line).toHaveAttribute('aria-hidden', 'true')
  })
}

test('a long step name stays in one piece on a tablet', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  const steps = page.getByRole('list', { name: 'Long sample task' })
  const heights = await Promise.all(
    ['Equipment', 'Accommodations'].map(async (name) => (await steps.getByText(name).boundingBox())?.height),
  )
  expect(heights[0]).toBeGreaterThan(0)
  expect(heights[1]).toBe(heights[0])
})

for (const width of [390, 1280]) {
  test(`the first cell of each row names the row at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const table = page.getByRole('table', { name: 'Sample responsive table' })
    await expect(table.getByRole('rowheader')).toHaveText([
      'Sample item one',
      'Sample item two',
      'Sample item three',
    ])
    await expect(table.locator('tbody th[scope="row"]')).toHaveCount(3)
  })
}

test('the heading of a filter panel fits the section it is in', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Sample filter panel', level: 3 })).toBeVisible()
})

test.describe('before the scripts load', () => {
  test.use({ javaScriptEnabled: false })

  test('every checkbox and radio button has its name', async ({ page }) => {
    for (const role of ['checkbox', 'radio'] as const) {
      const controls = await page.getByRole(role).all()
      expect(controls.length).toBeGreaterThan(0)
      for (const control of controls) await expect.soft(control).toHaveAccessibleName(/\S/)
    }
    // The name is that of its own label, whether the label stands beside it or around it.
    await expect(page.getByRole('checkbox', { name: 'Some chosen', exact: true })).toHaveCount(1)
    await expect(page.getByRole('radio', { name: /^Second sample The whole card/ })).toHaveCount(1)
  })
})

test('on a phone the table shows each column name, and screen readers get it from the header only', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const table = page.getByRole('table', { name: 'Sample responsive table' })
  const shown = await table
    .locator('tbody tr')
    .first()
    .locator('th, td')
    .evaluateAll((cells) =>
      cells.map((cell) => ({
        label: getComputedStyle(cell, '::before').content,
        column: cell.getAttribute('data-label') ?? '',
        text: cell.textContent,
      })),
    )
  expect(shown.length).toBeGreaterThan(1)
  // Still there for the eye.
  for (const { label, column } of shown) expect(label).toContain(`"${column}"`)

  // What Chromium itself hands to a screen reader: Playwright's own names are a calculation.
  const session = await page.context().newCDPSession(page)
  const { root } = await session.send('DOM.getDocument')
  const { nodeId } = await session.send('DOM.querySelector', {
    nodeId: root.nodeId,
    selector: '[aria-label="Sample responsive table"] table',
  })
  const { nodes } = await session.send('Accessibility.queryAXTree', { nodeId })
  const namesOf = (role: string) =>
    nodes.filter((node) => node.role?.value === role).map((node) => String(node.name?.value).trim())
  expect(namesOf('columnheader')).toEqual(shown.map(({ column }) => column))
  expect([...namesOf('rowheader').slice(0, 1), ...namesOf('cell').slice(0, shown.length - 1)]).toEqual(
    shown.map(({ text }) => text),
  )
})

const token = (name: string): Rgb => rgb(CONTRACT.get(name)!)
const section = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

/** How far two colours are apart on the colour wheel, in degrees. A grey is as far as can be. */
function apart(a: Rgb, b: Rgb) {
  const [one, other] = [hue(a), hue(b)]
  if (one === null || other === null) return 180
  const way = Math.abs(one - other)
  return Math.min(way, 360 - way)
}

/** The painted colour of its edge, one pixel in, halfway down the left side. */
async function edgeOf(page: Page, box: Locator) {
  const { height } = (await box.boundingBox())!
  const [colour] = await coloursAt(page, await box.screenshot({ scale: 'css' }), [[1, height / 2]])
  return colour!
}

for (const accent of ['green', 'cyan', 'purple', 'orange']) {
  test(`a stat tile in ${accent} has its number, icon and edge in that colour, and can be read`, async ({
    page,
  }) => {
    const tile = section(page, 'Stat tiles').getByRole('group', { name: `Sample in ${accent}` })
    await expect(tile).toBeVisible()
    const own = token(`neon-${accent}`)
    const number = tile.getByText(/^[\d,]+$/)
    const picture = await number.screenshot()
    const ink = await brightest(page, picture)
    expect(apart(ink, own), `the number: ${ink}`).toBeLessThan(12)
    const icon = await brightest(page, await tile.locator('svg').screenshot())
    expect(apart(icon, own), `the icon: ${icon}`).toBeLessThan(12)
    const edge = await edgeOf(page, tile)
    expect(apart(edge, own), `the edge: ${edge}`).toBeLessThan(12)

    // Large text needs 3:1. The label and the hint are measured with all other text in accessibility.spec.ts.
    const size = await number.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize))
    expect(size).toBeGreaterThanOrEqual(24)
    const [ground] = await coloursAt(page, picture, [[0, 0]])
    expect(contrast(ink, ground!), `${ink} on ${ground}`).toBeGreaterThanOrEqual(3)
  })
}

for (const { part, path, find } of [
  { part: 'filter panel', path: '/design', find: (page: Page) => section(page, 'Sample filter panel') },
  {
    part: 'sign-in card',
    path: '/design/sign-in',
    find: (page: Page) => page.locator('main div').filter({ has: page.getByRole('heading', { level: 1 }) }),
  },
]) {
  test(`the ${part} has a thin neon edge, as every card (FR-018)`, async ({ page }) => {
    await page.goto(path)
    const boxes = await find(page).all()
    const edges: Rgb[] = []
    for (const box of boxes) {
      const width = await box.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).borderLeftWidth),
      )
      if (width > 0) edges.push(await edgeOf(page, box))
    }
    expect(edges).toHaveLength(1)
    expect(apart(edges[0]!, token('neon-green')), `${edges[0]}`).toBeLessThan(12)
  })
}

for (const [name, [from, to]] of Object.entries(GRADIENTS)) {
  test(`the style guide has a linked tile in the ${name} gradient, which grows on focus`, async ({
    page,
  }) => {
    const tile = section(page, 'Gradients').getByRole('link', { name: new RegExp(name, 'i') })
    await expect(tile).toBeVisible()
    const { width, height } = (await tile.boundingBox())!
    const inset = 6
    const shown = await coloursAt(page, await tile.screenshot({ scale: 'css' }), [
      [inset, height / 2],
      [width - inset, height / 2],
    ])
    // At 135 degrees the way from corner to corner is shared by width and height.
    const start = (inset + height / 2) / (width + height)
    for (const [i, share] of [start, 1 - start].entries()) {
      const wanted = over(token(to), share, token(from))
      const off = Math.max(...wanted.map((channel, j) => Math.abs(channel - shown[i]![j]!)))
      expect(off, `${shown[i]} instead of ${wanted}`).toBeLessThan(16)
    }

    const grown = () =>
      tile.evaluate((element: HTMLElement) => element.getBoundingClientRect().width / element.offsetWidth)
    expect(await grown()).toBeCloseTo(1, 2)
    await tile.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(tile).toBeFocused()
    await expect.poll(grown).toBeCloseTo(1.05, 2)
  })
}

test('the style guide shows every text style in its size and weight', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const shown = await section(page, 'Text styles')
    .getByRole('listitem')
    .locator('*')
    .evaluateAll((elements) =>
      elements
        .filter((element) => element.checkVisibility())
        .filter((element) => [...element.childNodes].some((node) => node instanceof Text && node.data.trim()))
        .map((element) => {
          const { fontSize, fontWeight } = getComputedStyle(element)
          return `${Math.round(Number.parseFloat(fontSize))} pixels, ${fontWeight}`
        }),
    )
  // The table "Type" of contracts/design-tokens.md at 1440 pixels.
  for (const [style, look] of Object.entries({
    'home title': '112 pixels, 900',
    'inner page title': '72 pixels, 800',
    'home section title': '48 pixels, 700',
    'inner section title': '38 pixels, 700',
    'card title': '24 pixels, 700',
    lead: '20 pixels, 400',
    body: '16 pixels, 400',
    label: '14 pixels, 500',
    badge: '12 pixels, 600',
  })) {
    expect.soft(shown, style).toContain(look)
  }
})

for (const [kind, colour] of Object.entries({
  success: 'success',
  info: 'info',
  warning: 'warning',
  error: 'destructive',
})) {
  test(`the ${kind} toast has an icon in its own colour`, async ({ page }) => {
    await page.getByRole('button', { name: `Show ${kind}`, exact: true }).click()
    const toast = page.locator('[data-slot="toast"]')
    await expect(toast).toBeVisible()
    // So that it does not close by itself.
    await toast.hover()
    const icon = toast.locator('svg').first()
    await expect
      .poll(async () => apart(await brightest(page, await icon.screenshot()), token(colour)))
      .toBeLessThan(12)
  })
}

test.describe('the style guide shows the movements that end by themselves', () => {
  test('the logo', async ({ page }) => {
    await expect(section(page, 'Motion').getByText('EG', { exact: true })).toBeVisible()
  })

  test('the parts of a hero, which arrive one after the other within a second', async ({ page }) => {
    // Listening from the start: they arrive as the page opens.
    await page.addInitScript(() => {
      const starts: { target: EventTarget | null; delay: number; end: number }[] = []
      Object.assign(window, { starts })
      document.addEventListener('animationstart', ({ target, animationName }) => {
        const own = target instanceof Element ? target.getAnimations() : []
        const one = own.find((each) => each instanceof CSSAnimation && each.animationName === animationName)
        const timing = one?.effect?.getComputedTiming()
        if (timing) starts.push({ target, delay: timing.delay ?? 0, end: Number(timing.endTime) })
      })
    })
    await page.reload()
    const motion = section(page, 'Motion')
    await expect(motion).toBeVisible()
    const arrivals = () =>
      motion.evaluate((area) => {
        const { starts } = window as unknown as {
          starts: { target: Node; delay: number; end: number }[]
        }
        return starts.filter(({ target }) => area.contains(target)).map(({ delay, end }) => ({ delay, end }))
      })
    await expect.poll(async () => (await arrivals()).length).toBeGreaterThanOrEqual(3)
    const parts = await arrivals()
    expect(new Set(parts.map(({ delay }) => delay)).size, 'each at its own time').toBe(parts.length)
    expect(Math.max(...parts.map(({ end }) => end))).toBeLessThanOrEqual(1000)
  })

  test('a list whose items rise in turn the first time it is seen, and then stay', async ({ page }) => {
    const list = section(page, 'Motion').getByRole('list')
    await expect(list).toHaveCount(1)
    const items = list.getByRole('listitem')
    const opacities = () =>
      items.evaluateAll((all) => all.map((item) => Number(getComputedStyle(item).opacity)))
    const count = await items.count()
    // From the seventh on they rise together (contracts/design-tokens.md).
    expect(count).toBeGreaterThanOrEqual(4)
    expect(count).toBeLessThanOrEqual(6)
    const all = (value: number) => Array.from({ length: count }, () => value)
    await expect.poll(opacities, 'they wait below the screen').toEqual(all(0))

    // Stops the movement just before the last item is there, and looks at all of them in that moment.
    const moment = await list.evaluate(
      (element) =>
        new Promise<number[]>((resolve) => {
          element.addEventListener(
            'animationstart',
            () => {
              const moves = element.getAnimations({ subtree: true })
              for (const one of moves) {
                one.pause()
                one.currentTime = 450
              }
              resolve([...element.children].map((item) => Number(getComputedStyle(item).opacity)))
              for (const one of moves) one.play()
            },
            { once: true },
          )
          element.scrollIntoView({ block: 'center', behavior: 'instant' })
        }),
    )
    for (const [i, opacity] of moment.slice(1).entries()) {
      expect(opacity, `item ${i + 2} is behind the one before it: ${moment}`).toBeLessThan(moment[i]!)
    }
    await expect.poll(opacities, 'they stay').toEqual(all(1))

    await list.evaluate((element) => {
      element.addEventListener('animationstart', () => element.setAttribute('data-moved-again', ''))
      window.scrollTo({ top: 0, behavior: 'instant' })
    })
    await expect(list).not.toBeInViewport()
    expect(await opacities()).toEqual(all(1))
    await list.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect(list).toBeInViewport()
    expect(await opacities()).toEqual(all(1))
    await expect(list).not.toHaveAttribute('data-moved-again')
  })
})
