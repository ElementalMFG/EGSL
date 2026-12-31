import { expect, test, type Locator } from '@playwright/test'
import { expectNoSidewaysScroll } from './support/layout'

// How the parts in components/ui behave, on the reference page (FR-009, FR-021).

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
