import { test } from '@playwright/test'
import { openOverlay, OVERLAYS } from './support/overlays'
import { PAGES } from './support/pages'
import { expectApproved } from './support/picture'
import { visit } from './support/visit'

// Pictures of every page and of the open menus, compared with the approved ones (T057; FR-026, SC-011,
// research R14). playwright.config.ts runs this file in desktop and mobile only. After a wanted change:
//   npm run test:e2e -- pictures --update-snapshots
// and the pull request shows the old and the new pictures.

// The sparkle is still dots at fixed places then.
test.use({ contextOptions: { reducedMotion: 'reduce' } })
// A picture counts once two in a row are the same, which takes a busy machine a while on the longest page.
test.describe.configure({ timeout: 90_000 })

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
