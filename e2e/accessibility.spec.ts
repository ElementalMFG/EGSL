import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { NodeResult } from 'axe-core'
import { declarations, read } from '../tests/design/css'
import { openOverlay, OVERLAYS } from './support/overlays'
import { PAGES } from './support/pages'
import { visit } from './support/visit'

// WCAG 2.2 AA on every page at phone and desktop size, closed and with everything open (T026; FR-013,
// SC-001, User Story 3 scenarios 1 and 3).

// Nothing is measured halfway through a fade. motion.spec.ts looks at the movement itself.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

/** Base UI stands an empty, tabbable, hidden element on each side of what is open, to pass focus on. */
const FOCUS_GUARD = 'span[data-base-ui-focus-guard][aria-hidden="true"]:empty'

/**
 * axe cannot judge text on a gradient or glow. contrast.test.ts calculates the weakest point of each of
 * these, and of every gradient that is built from classes; stage-contrast.spec.ts does it for the text on
 * the stage. Extend the calculation before this list.
 */
const CALCULATED = '.section-glow, .card-glow, .heading-gradient, .footer-light, [class*="bg-linear-"]'

const colour = (name: string) => {
  const found = declarations(read('app/globals.css')).find(
    ({ path, property }) => path.join() === ':root' && property === `--${name}`,
  )
  if (!found) throw new Error(`app/globals.css has no --${name}`)
  return found.value
}

/** The text that axe left open and that no calculation covers. `inside` leaves out what lies behind. */
async function uncovered(page: Page, nodes: NodeResult[], inside?: string): Promise<string[]> {
  const doubts = nodes.map((node) => ({
    target: node.target.join(' '),
    why: node.any[0]?.data?.messageKey ?? 'no reason given',
    causes: node.any[0]?.relatedNodes?.map((related) => related.target.join(' ')) ?? [],
  }))
  return page.evaluate(
    ({ doubts, calculated, glow, mainButton, inside }) => {
      const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      if (!canvas) throw new Error('no canvas')
      const luminance = (colour: string) => {
        canvas.clearRect(0, 0, 1, 1)
        canvas.fillStyle = colour
        canvas.fillRect(0, 0, 1, 1)
        const [r = 0, g = 0, b = 0, alpha] = canvas.getImageData(0, 0, 1, 1).data
        if (alpha !== 255) return null
        const [red = 0, green = 0, blue = 0] = [r, g, b].map((channel) => {
          const share = channel / 255
          return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue
      }
      /** The calculations are for the readable colours at full strength: the shown one must be that. */
      const readableOn = (element: Element, brightest: string) => {
        for (let part: Element | null = element; part; part = part.parentElement) {
          if (getComputedStyle(part).opacity !== '1') return false
        }
        const text = luminance(getComputedStyle(element).color)
        return text !== null && (text + 0.05) / ((luminance(brightest) ?? 1) + 0.05) >= 4.5
      }
      /** What the text stands on. axe may name a glow and miss a nearer gradient on top of it. */
      const nearestPicture = (element: Element) => {
        for (let part: Element | null = element; part; part = part.parentElement) {
          for (const layer of [undefined, '::before', '::after']) {
            const { backgroundImage, content } = getComputedStyle(part, layer)
            if (backgroundImage !== 'none' && !(layer && content === 'none')) return part
          }
        }
        return null
      }
      /** The stage shines behind the clear header, but only into its lowest 8 pixels. */
      const aboveTheStage = (element: Element, cause: Element | null) => {
        const header = element.closest('header')
        return (
          header !== null &&
          cause?.matches('.stage-lamp') === true &&
          element.getBoundingClientRect().bottom <= header.getBoundingClientRect().bottom - 8
        )
      }

      return doubts.flatMap(({ target, why, causes }) => {
        const element = document.querySelector(target)
        if (!element) return [`${target}: it is gone`]
        // What lies behind was judged when nothing was open.
        if (inside && !element.closest(inside)) return []
        if (element.closest('.stage-text')) return []
        const picture = nearestPicture(element)
        const reasons = causes.map((cause) => document.querySelector(cause))
        if (picture) reasons.push(picture)
        const culprit = reasons.find(
          (reason) => !reason?.matches(calculated) && !aboveTheStage(element, reason),
        )
        const readable =
          picture?.matches('.heading-gradient') ||
          readableOn(element, picture?.matches('.from-primary-to') ? mainButton : glow)
        if (causes.length > 0 && culprit === undefined && readable) return []
        const text = element.textContent.trim().slice(0, 40)
        const on = culprit ?? picture
        const place = on ? `<${on.tagName.toLowerCase()} class="${on.className}">`.slice(0, 90) : 'nothing'
        return [`"${text}" on ${place}: ${why}`]
      })
    },
    {
      doubts,
      calculated: CALCULATED,
      glow: colour('glow'),
      mainButton: colour('primary-to'),
      inside,
    },
  )
}

async function check(page: Page, inside?: string) {
  const { violations, incomplete } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude(FOCUS_GUARD)
    .analyze()
  const contrast = incomplete.filter(({ id }) => id === 'color-contrast').flatMap(({ nodes }) => nodes)
  const crashed = (node: NodeResult) => node.none.find(({ id }) => id === 'error-occurred')
  return {
    violations: violations.flatMap(({ id, nodes }) =>
      nodes.map((node) => `${id}: ${node.target.join(' ')} ${node.html}`),
    ),
    // axe skips a rule for the whole page when it breaks down on one element, and only mentions it here.
    skipped: incomplete.flatMap(({ id, nodes }) =>
      nodes
        .filter(crashed)
        .map((node) => `${id}, at ${node.target.join(' ')}: ${crashed(node)?.data?.message}`),
    ),
    undecided: await uncovered(
      page,
      contrast.filter((node) => !crashed(node)),
      inside,
    ),
  }
}

async function expectAccessible(page: Page, inside?: string) {
  const { violations, skipped, undecided } = await check(page, inside)
  expect.soft(violations, 'WCAG violations').toEqual([])
  expect.soft(skipped, 'rules that axe gave up on for the whole page').toEqual([])
  expect.soft(undecided, 'text whose contrast nothing has checked').toEqual([])
}

for (const { path } of PAGES) {
  test(`${path} has no WCAG 2.2 AA violations`, async ({ page }) => {
    await visit(page, path)
    await expectAccessible(page)
  })
}

for (const overlay of OVERLAYS) {
  test(`${overlay.name} has no WCAG 2.2 AA violations when open`, async ({ page }) => {
    await openOverlay(page, overlay)
    await overlay.find(page).evaluate((element) => element.setAttribute('data-under-test', ''))
    await expectAccessible(page, '[data-under-test]')
  })
}

test.describe('the check itself', () => {
  test('still finds a hidden control in an open menu, next to the focus guards', async ({ page }) => {
    const [menu] = OVERLAYS
    if (!menu) throw new Error('nothing to open')
    await openOverlay(page, menu)
    await expect(page.locator(FOCUS_GUARD).first()).toBeAttached()
    await menu.find(page).evaluate((element) => {
      const hidden = document.createElement('div')
      hidden.setAttribute('aria-hidden', 'true')
      hidden.innerHTML = '<button id="planted">Planted</button>'
      element.append(hidden)
    })
    const { violations } = await check(page)
    expect(violations).toEqual([expect.stringMatching(/^aria-hidden-focus: .*planted/)])
  })

  test('names faint text on a glow, and text on a gradient of another kind', async ({ page }) => {
    await visit(page, '/contact')
    await page.locator('.section-glow').evaluate((glow) => {
      const plant = (text: string, style: string) => {
        const line = document.createElement('p')
        line.textContent = text
        line.setAttribute('style', style)
        glow.append(line)
      }
      plant('Planted faint text', 'color: var(--brand-deep)')
      plant('Planted see-through text', 'opacity: 0.4')
      plant('Planted gradient', 'background: linear-gradient(white, black)')
      plant('Planted readable text', 'color: var(--foreground)')
    })
    const planted = (await check(page)).undecided.filter((line) => line.startsWith('"Planted'))
    expect(planted.map((line) => line.split('"')[1])).toEqual([
      'Planted faint text',
      'Planted see-through text',
      'Planted gradient',
    ])
  })
})

test.describe('what a screen reader announces', () => {
  /** The reference page of single blocks stands in no frame. */
  const FRAMELESS = ['/design']

  for (const { path } of PAGES) {
    test(`${path} has its language, one main heading and its landmarks`, async ({ page }) => {
      await visit(page, path)
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')

      const heading = page.getByRole('heading', { level: 1 })
      await expect(heading).toHaveCount(1)
      await expect(heading).toHaveAccessibleName(/\S/)
      await expect(page.getByRole('main')).toHaveCount(1)
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveCount(1)

      if (FRAMELESS.includes(path)) return
      await expect(page.getByRole('banner')).toHaveCount(1)
      await expect(page.getByRole('contentinfo')).toHaveCount(1)
      await expect(page.getByRole('navigation', { name: 'Footer' })).toHaveCount(1)
      const button = page.getByRole('banner').getByRole('button', { name: 'Menu' })
      if (await button.isVisible()) await button.click()
      await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1)
    })
  }

  test('every page has a title of its own', async ({ page }) => {
    const titles: string[] = []
    for (const { path } of PAGES) {
      await visit(page, path)
      titles.push(await page.title())
    }
    expect(titles.filter((title) => title.trim() === '')).toEqual([])
    expect([...new Set(titles)]).toEqual(titles)
  })
})
