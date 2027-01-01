import { expect, test, type Page } from '@playwright/test'
import { settled, visit } from './support/visit'

// On paper there are only the contents, and all of them: no header and no menu, which nobody can press there
// and which would lie over the text, on every sheet (T036). playwright.config.ts runs this in Chromium only,
// where `page.pdf()` makes the real sheets. The admin menu that stands at the side is in admin-frame.spec.ts.

const A4 = { width: 794, height: 1123 }
const PHONE = { width: 390, height: 844 }

test.skip(({ isMobile }) => isMobile, 'the sizes are set here')

const menuOf = (page: Page) => page.getByRole('dialog', { name: 'Menu', includeHidden: true })

/** The words that can be seen in the contents and the footer. Buttons do nothing on paper. */
const words = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = []
    for (const part of document.querySelectorAll('main, footer')) {
      const texts = document.createTreeWalker(part, NodeFilter.SHOW_TEXT)
      while (texts.nextNode()) {
        const element = texts.currentNode.parentElement!
        const text = texts.currentNode.textContent!.trim()
        if (!text || element.closest('button, script, style, noscript, .sr-only')) continue
        const range = document.createRange()
        range.selectNodeContents(texts.currentNode)
        const { width, height, bottom } = range.getBoundingClientRect()
        // Above the page there is no paper.
        const onPaper = width * height > 0 && bottom + window.scrollY > 0
        if (onPaper && element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
          found.push(text)
      }
    }
    return found
  })

const sheets = async (page: Page) =>
  (await page.pdf()).toString('latin1').match(/\/Type\s*\/Page\b/g)?.length ?? 0

for (const path of ['/', '/contact']) {
  test(`the header of ${path} is not printed, and the contents are`, async ({ page }) => {
    await visit(page, path, A4)
    const shown = await words(page)
    expect(shown.length).toBeGreaterThan(5)
    await page.emulateMedia({ media: 'print' })
    await expect.soft(page.locator('header')).toBeHidden()
    // Lists that still wait below the screen are printed too, so there may be more.
    expect(await words(page)).toEqual(expect.arrayContaining(shown))
  })
}

for (const path of ['/', '/contact', '/design/admin']) {
  test(`an open menu on ${path} is not printed, and the contents are, in full`, async ({ page }) => {
    await visit(page, path, PHONE)
    const all = await sheets(page)
    expect(all).toBeGreaterThan(0)
    await page.emulateMedia({ media: 'print' })
    const printed = await words(page)
    expect(printed.length).toBeGreaterThan(5)
    // Not 'screen': the sheets would then be made with the styles of the screen.
    await page.emulateMedia({ media: null })

    await page.getByRole('button', { name: 'Menu', exact: true }).click()
    await expect(menuOf(page)).toBeVisible()
    await settled(page)
    expect(await sheets(page), 'sheets of paper').toBe(all)
    await page.emulateMedia({ media: 'print' })
    await expect.soft(menuOf(page)).toBeHidden()
    // The veil between the menu and the page.
    await expect.soft(page.locator('[data-slot="sheet-overlay"]')).toBeHidden()
    expect(await words(page)).toEqual(printed)
  })
}
