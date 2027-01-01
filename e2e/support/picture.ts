import { existsSync } from 'node:fs'
import { basename } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

const LOOK = { animations: 'disabled', caret: 'hide', scale: 'css' } as const

/**
 * Compares the page with its approved picture. It evens out the year in the footer and the reference code of
 * an error, a hash that changes with the build.
 */
export async function expectApproved(page: Page, name: string, fullPage: boolean) {
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].map(({ family, status }) => `${family}: ${status}`)
  })
  expect(fonts, 'the typeface has loaded').toContain('Inter: loaded')

  // What changes by itself gets the value of the approved pictures: the year in the footer, and the code.
  await page.evaluate(() => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const text = texts.currentNode as Text
      if (text.parentElement?.textContent.includes('©')) text.data = text.data.replace(/\b20\d\d\b/, '2026')
      if (/^Reference\b/.test(text.parentElement?.closest('p')?.textContent ?? '')) {
        text.data = text.data.replace(/\d{5,}/, '1234567890')
      }
    }
  })

  const file = `${name}.png`
  const info = test.info()
  const updating = !['default', 'none'].includes(info.config.updateSnapshots)
  // Playwright would write a missing picture itself, and the next run would take it for an approved one.
  if (!updating && !existsSync(info.snapshotPath(file, { kind: 'screenshot' }))) {
    await info.attach(file, { body: await page.screenshot({ ...LOOK, fullPage }), contentType: 'image/png' })
    throw new Error(
      `There is no approved picture "${file}" for ${info.project.name}. The report has the present one. ` +
        `When the owner has approved the look: npm run test:e2e -- ${basename(info.file, '.spec.ts')} --update-snapshots`,
    )
  }
  const picture = { ...LOOK, fullPage, timeout: 60_000 }
  // Whatever can be seen counts, down to one pixel.
  await expect(page).toHaveScreenshot(file, { ...picture, threshold: 0.01, maxDiffPixels: 0 })
  // A token changed by a hair counts too. But processors round gradients differently: this computer and GitHub's
  // differ by one step of 255 in up to 77 pixels of a page, while one step of the green alters at least 1819.
  await expect(page).toHaveScreenshot(file, { ...picture, threshold: 0, maxDiffPixels: 150 })
}
