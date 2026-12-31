import { existsSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { openOverlay, OVERLAYS } from './support/overlays'
import { PAGES } from './support/pages'
import { visit } from './support/visit'

// Pictures of every page and of the open menus, compared with the approved ones (T057; FR-026, SC-011,
// research R14). playwright.config.ts runs this file in desktop and mobile only. After a wanted change:
//   npm run test:e2e -- pictures --update-snapshots
// and the pull request shows the old and the new pictures.

// The sparkle is still dots at fixed places then.
test.use({ contextOptions: { reducedMotion: 'reduce' } })
// A picture counts once two in a row are the same, which takes a busy machine a while on the longest page.
test.describe.configure({ timeout: 90_000 })

const LOOK = { animations: 'disabled', caret: 'hide', scale: 'css' } as const

async function expectApproved(page: Page, name: string, fullPage: boolean) {
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].map(({ family, status }) => `${family}: ${status}`)
  })
  expect(fonts, 'the typeface has loaded').toContain('Inter: loaded')

  // The year in the footer is the only thing that changes by itself. It gets the year of the approved pictures.
  await page.evaluate(() => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const text = texts.currentNode as Text
      if (text.parentElement?.textContent.includes('©')) text.data = text.data.replace(/\b20\d\d\b/, '2026')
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
        'When the owner has approved the look: npm run test:e2e -- pictures --update-snapshots',
    )
  }
  // Every pixel counts and no difference in colour is too small, or a changed token could pass.
  await expect(page).toHaveScreenshot(file, {
    ...LOOK,
    fullPage,
    threshold: 0,
    maxDiffPixels: 0,
    timeout: 60_000,
  })
}

for (const { path } of PAGES) {
  test(`${path} looks as approved`, async ({ page }) => {
    await visit(page, path)
    await expectApproved(page, path === '/' ? 'home' : path.slice(1).replaceAll('/', '-'), true)
  })
}

for (const { name, file, phone } of [
  { name: 'the header drop-down', file: 'open-drop-down', phone: false },
  { name: 'the phone menu of /design/frame', file: 'open-phone-menu', phone: true },
]) {
  test(`${name} looks as approved when it is open`, async ({ page, isMobile }) => {
    test.skip(isMobile !== phone, phone ? 'a wide screen has no phone menu' : 'a phone has no drop-down')
    const overlay = OVERLAYS.find((one) => one.name === name)
    if (!overlay) throw new Error(`e2e/support/overlays.ts has no "${name}"`)
    await openOverlay(page, overlay)
    await expectApproved(page, file, false)
  })
}
