import { expect, type Page } from '@playwright/test'

/** Opens a page and waits until its scripts work: before that, controls have no names and do nothing. */
export async function visit(page: Page, path: string, size?: { width: number; height: number }) {
  if (size) await page.setViewportSize(size)
  expect((await page.goto(path))?.status(), `the answer for ${path}`).toBe(200)
  await page.waitForFunction(() => {
    // Not the hidden fields that a form carries for visitors without scripts: React leaves them alone.
    const controls = [...document.querySelectorAll('a, button, input:not([type="hidden"])')]
    // A page that is still empty has none.
    return (
      controls.length > 0 &&
      // React marks each element it has taken over.
      controls.every((element) => Object.keys(element).some((key) => key.startsWith('__reactProps$')))
    )
  })
  await settled(page)
}

/** Waits until nothing fades or slides any more. Left out is what the scroll position drives or what never stops. */
export async function settled(page: Page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter((one) => one.timeline instanceof DocumentTimeline && one.playState === 'running')
            .filter((one) => one.effect?.getComputedTiming().endTime !== Infinity).length +
          document.querySelectorAll('[data-starting-style], [data-ending-style]').length,
      ),
    )
    .toBe(0)
}
