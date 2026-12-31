import { expect, test, type Locator } from '@playwright/test'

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
