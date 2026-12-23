import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// Every public page is added here as it is built. WCAG 2.2 AA (plan section 4.6).
const PUBLIC_PAGES = ['/']

for (const url of PUBLIC_PAGES) {
  test(`${url} has no WCAG 2.2 AA violations`, async ({ page }) => {
    await page.goto(url)
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
  })
}
