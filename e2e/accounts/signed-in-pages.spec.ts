import type { Page } from '@playwright/test'
import { visit } from '../support/visit.ts'
import { bringSession } from './support/browser.ts'
import { expectAccessible, expectFits, heading, main } from './support/pages.ts'
import { makeAdmin, makePerson, signIn } from './support/people.ts'
import { expect, test } from './support/test.ts'

// 006 T044: the checks of 002 for the pages that need a session, which e2e/support/pages.ts cannot list: widths,
// keyboard and reduced motion (FR-026, SC-007). Their steps are looked at in account.spec.ts and admin.spec.ts.

test.use({ contextOptions: { reducedMotion: 'reduce' }, actionTimeout: 10_000 })
test.describe.configure({ timeout: 60_000 })

/** The last two are wide and normal screens at 200% zoom. */
const SIZES = [
  ...[1920, 1440, 1279, 1024, 768, 390, 360, 320].map((width) => ({ width, height: 900 })),
  { width: 720, height: 450 },
  { width: 640, height: 360 },
]

/** Goes through the page with the Tab key. Returns what never had the focus, and what had it without showing it. */
async function walk(page: Page) {
  const count = await page.evaluate(() => {
    // What a walk at another width left.
    document.querySelectorAll('[data-stop]').forEach((one) => one.removeAttribute('data-stop'))
    const all = [...document.querySelectorAll<HTMLElement>('a[href], button, input:not([type="hidden"])')]
    const stops = all.filter((one) => one.tabIndex >= 0 && one.checkVisibility({ visibilityProperty: true }))
    stops.forEach((one, i) => (one.dataset.stop = `${i} ${one.innerText || one.ariaLabel || one.id}`))
    return stops.length
  })
  expect(count).toBeGreaterThan(5)
  const seen = new Set<string>()
  const faint: string[] = []
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    scrollTo(0, 0)
  })
  for (let presses = 0; presses < count + 3; presses++) {
    await page.keyboard.press('Tab')
    const stop = await page.evaluate(() => {
      const element = document.activeElement
      if (!(element instanceof HTMLElement) || !element.dataset.stop) return null
      const { left, top, width, height } = element.getBoundingClientRect()
      const onTop = document.elementFromPoint(left + width / 2, top + height / 2)
      const { outlineStyle, outlineWidth } = getComputedStyle(element)
      return {
        name: element.dataset.stop,
        shows:
          outlineStyle !== 'none' &&
          Number.parseFloat(outlineWidth) >= 2 &&
          !!onTop &&
          (element.contains(onTop) || onTop.contains(element)),
      }
    })
    if (!stop) continue
    seen.add(stop.name)
    if (!stop.shows) faint.push(stop.name)
  }
  const never = await page.evaluate(
    (seen) =>
      [...document.querySelectorAll<HTMLElement>('[data-stop]')]
        .map(({ dataset }) => dataset.stop!)
        .filter((name) => !seen.includes(name)),
    [...seen],
  )
  return { never, faint }
}

for (const { path, title, admin } of [
  { path: '/customer', title: 'My Account', admin: false },
  { path: '/admin/team', title: 'Team', admin: true },
  { path: '/admin/customers?q=example.test', title: 'Customers', admin: true },
]) {
  test(`${path} fits every width, works by keyboard, and stands still with reduced motion`, async ({
    page,
    context,
  }) => {
    const person = await makePerson()
    await bringSession(context, admin ? (await makeAdmin()).session : (await signIn(person)).session)
    await visit(page, path)
    await expect(heading(page)).toHaveText(title)
    await expectAccessible(page)

    for (const size of SIZES) await expectFits(page, size)

    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 })
      expect(await walk(page), `by keyboard at ${width}`).toEqual({ never: [], faint: [] })
    }

    await main(page).getByRole('button').first().hover()
    // A colour may still fade, and the line of the header follows the scrolling.
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        .filter(({ timeline }) => timeline instanceof DocumentTimeline)
        .map((one) => (one instanceof CSSTransition ? one.transitionProperty : 'an animation'))
        .filter((what) => !/color|shadow|fill|stroke/.test(what)),
    )
    expect(moving).toEqual([])
  })
}
