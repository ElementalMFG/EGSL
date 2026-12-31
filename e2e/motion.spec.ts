import { expect, test, type Page } from '@playwright/test'
import { build } from '../tests/design/css'
import { openOverlay, OVERLAYS, type Overlay } from './support/overlays'
import { PAGES } from './support/pages'
import { settled, visit } from './support/visit'

// What moves, and what does not for visitors who asked for less (T029; FR-011, FR-012, SC-007, research R9).
// The rules in the style sheet itself are checked in tests/design/contrast.test.ts.

/** Position and opacity: `translate`, `scale` and `rotate` are parts of the transform. */
const MAY_MOVE = ['transform', 'translate', 'scale', 'rotate', 'opacity']

interface Movement {
  /** The name of the keyframes, or "transition". */
  name: string
  on: string
  properties: string[]
}

declare global {
  interface Window {
    seenMotion: Map<string, Movement>
  }
}

/** From the first frame on, writes down everything that is animated in any way. */
const watchMotion = (page: Page) =>
  page.addInitScript(() => {
    const seen = (window.seenMotion = new Map<string, Movement>())
    const nameOf = (element: Element | null) =>
      element
        ? `<${element.tagName.toLowerCase()} class="${(element.getAttribute('class') ?? '').slice(0, 60)}">`
        : 'nothing'
    const add = (movement: Movement) => seen.set(JSON.stringify(movement), movement)
    // Some are over within a frame.
    document.addEventListener('transitionrun', ({ target, propertyName, pseudoElement }) => {
      if (target instanceof Element) {
        add({ name: 'transition', on: nameOf(target) + pseudoElement, properties: [propertyName] })
      }
    })
    const look = () => {
      for (const one of document.getAnimations()) {
        const effect = one.effect instanceof KeyframeEffect ? one.effect : null
        const properties = (effect?.getKeyframes() ?? [])
          .flatMap((frame) => Object.keys(frame))
          .filter((key) => !['offset', 'computedOffset', 'easing', 'composite'].includes(key))
          .map((key) => key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`))
        add({
          name: one instanceof CSSAnimation ? one.animationName : 'transition',
          on: nameOf(effect?.target ?? null) + (effect?.pseudoElement ?? ''),
          properties: [...new Set(properties)],
        })
      }
      requestAnimationFrame(look)
    }
    look()
  })

/**
 * The one decided exception: the header turns solid by switching its background in a single step, which
 * is not movement. Its own test is below. Nothing else may use it.
 */
const isHeaderSwitch = ({ name, on, properties }: Movement) =>
  name === 'header-solid' &&
  /^<header [^>]*>$/.test(on) &&
  properties.length === 1 &&
  properties[0] === 'background-color'

const movements = async (page: Page) =>
  (await page.evaluate(() => [...window.seenMotion.values()])).filter((one) => !isHeaderSwitch(one))

const controlsOf = (page: Page) =>
  page.locator('a, button, input, textarea, [role="checkbox"], [role="radio"], .card-glow, tbody tr')

/** Everything a visitor does without leaving the page: scrolling, pointing and moving the focus. */
async function useThePage(page: Page, isMobile: boolean) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
  for (const share of [0, 0.02, 0.25, 0.5, 0.75, 1, 0]) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), height * share)
    await page.waitForTimeout(50)
  }
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab')
  if (isMobile) return
  for (const control of await controlsOf(page).all()) {
    if (!(await control.isVisible())) continue
    await control.hover({ force: true })
  }
}

/** Every transition written in the style sheet that would move something else, whether seen or not. */
const wrongTransitions = (page: Page) =>
  page.evaluate((allowed) => {
    const wrong = new Set<string>()
    for (const element of document.querySelectorAll('body, body *')) {
      for (const part of ['', '::before', '::after']) {
        const style = getComputedStyle(element, part || undefined)
        if (part && style.content === 'none') continue
        const durations = style.transitionDuration.split(', ').map(Number.parseFloat)
        style.transitionProperty.split(', ').forEach((property, i) => {
          if (durations[i % durations.length] === 0 || property === 'none') return
          if (allowed.includes(property)) return
          wrong.add(`${property} on <${element.tagName.toLowerCase()} class="${element.className}">${part}`)
        })
      }
    }
    return [...wrong]
  }, MAY_MOVE)

const expectOnlyAllowed = async (page: Page) => {
  const wrong = (await movements(page)).filter(({ properties }) =>
    properties.some((property) => !MAY_MOVE.includes(property)),
  )
  expect.soft(wrong, 'animated, but neither position nor opacity').toEqual([])
  expect.soft(await wrongTransitions(page), 'transitions of something else').toEqual([])
}

/** Text that is on the page but see-through, before the visitor has scrolled at all. */
const fadedText = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((element) => element.checkVisibility() && !element.matches('script, style, noscript, option'))
      .filter((element) => [...element.childNodes].some((node) => node instanceof Text && node.data.trim()))
      .filter((element) => {
        for (let part: Element | null = element; part; part = part.parentElement) {
          if (Number(getComputedStyle(part).opacity) < 1) return true
        }
        return false
      })
      .map((element) => element.textContent.trim().slice(0, 40)),
  )

async function close(page: Page, { kind, find }: Overlay) {
  if (kind === 'toast') {
    await find(page).hover()
    await find(page).locator('[data-slot="toast-close"]').click()
  } else {
    await page.keyboard.press('Escape')
  }
  await expect(find(page)).toBeHidden()
}

/** No page uses the reveal yet, so these tests bring their own blocks, far below the first screen. */
async function plantReveals(page: Page, css: string) {
  await page.addStyleTag({ content: css })
  await page.locator('main').evaluate((main) => {
    for (const name of ['first', 'last']) {
      const block = document.createElement('section')
      block.id = `reveal-${name}`
      block.className = 'reveal'
      block.style.marginTop = '1500px'
      block.textContent = `The ${name} block`
      main.append(block)
    }
    // The last block ends the page.
    document.querySelector('body > footer')?.remove()
  })
}
const stateOf = (page: Page, name: 'first' | 'last') =>
  page.locator(`#reveal-${name}`).evaluate((block) => {
    const { opacity, transform } = getComputedStyle(block)
    return { opacity: Number(opacity), moved: !['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(transform) }
  })
const AT_REST = { opacity: 1, moved: false }

test.describe('for everyone', () => {
  for (const { path } of PAGES) {
    test(`${path} moves nothing but position and opacity`, async ({ page, isMobile }) => {
      test.setTimeout(60_000)
      await watchMotion(page)
      await visit(page, path)
      await useThePage(page, isMobile)
      await expectOnlyAllowed(page)
    })
  }

  for (const overlay of OVERLAYS) {
    test(`${overlay.name} opens and closes by position and opacity alone`, async ({ page }) => {
      await watchMotion(page)
      await openOverlay(page, overlay)
      await expectOnlyAllowed(page)
      await close(page, overlay)
      await expectOnlyAllowed(page)
      // It did move, so there was something to look at.
      expect((await movements(page)).length).toBeGreaterThan(0)
    })
  }

  test('the header switches its background in one step', async ({ page }) => {
    await watchMotion(page)
    await visit(page, '/contact')
    const header = page.getByRole('banner')
    const colours = new Set<string>()
    for (const top of [0, 0.25, 0.5, 0.75, 1, 2, 5, 20, 64, 200]) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top)
      await page.waitForTimeout(50)
      colours.add(await header.evaluate((element) => getComputedStyle(element).backgroundColor))
    }
    expect([...colours], 'clear, then solid').toHaveLength(2)
    const switches = await page.evaluate(() =>
      [...window.seenMotion.values()].filter(({ name }) => name === 'header-solid'),
    )
    expect(switches).toHaveLength(1)
    expect(switches.filter((one) => !isHeaderSwitch(one))).toEqual([])
  })

  test('a block that rises into view starts hidden and always finishes', async ({ page }) => {
    await visit(page, '/contact')
    await plantReveals(page, await build(['reveal']))
    await expect.poll(async () => (await stateOf(page, 'first')).opacity).toBe(0)
    for (const name of ['first', 'last'] as const) {
      await page.locator(`#reveal-${name}`).evaluate((block) => block.scrollIntoView({ block: 'center' }))
      await expect.poll(() => stateOf(page, name)).toEqual(AT_REST)
    }
  })
})

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  for (const { path } of PAGES) {
    test(`${path} shows everything at once, and nothing is animated`, async ({ page, isMobile }) => {
      test.setTimeout(60_000)
      await watchMotion(page)
      await visit(page, path)
      expect.soft(await fadedText(page), 'text that is not there yet').toEqual([])
      await useThePage(page, isMobile)
      expect.soft(await movements(page)).toEqual([])
    })

    test(`${path} stays where it is under the pointer`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'a phone has no pointer')
      test.setTimeout(60_000)
      await visit(page, path)
      const moved: string[] = []
      for (const control of await controlsOf(page).all()) {
        if (!(await control.isVisible()) || (await control.isDisabled())) continue
        await control.scrollIntoViewIfNeeded()
        const place = () =>
          control.evaluate((element) => {
            const { left, top, width, height } = element.getBoundingClientRect()
            return [left, top, width, height].map(Math.round).join(' ')
          })
        await page.mouse.move(0, 0)
        const before = await place()
        await control.hover({ force: true })
        const name = `"${(await control.textContent())?.trim().slice(0, 40)}"`
        if ((await place()) !== before) moved.push(`${name} when pointed at`)
        await page.mouse.down()
        if ((await place()) !== before) moved.push(`${name} when pressed`)
        // Letting go elsewhere presses nothing.
        await page.mouse.move(0, 0)
        await page.mouse.up()
      }
      expect(moved).toEqual([])
    })
  }

  for (const overlay of OVERLAYS) {
    test(`${overlay.name} is there at once, and gone at once`, async ({ page }) => {
      await watchMotion(page)
      await visit(page, overlay.path, overlay.size)
      const trigger = overlay.trigger(page)
      await trigger.scrollIntoViewIfNeeded()
      // Every place and strength in which each part of it is painted, frame by frame.
      const frames = page.evaluate(
        () =>
          new Promise<string[][]>((resolve) => {
            const states = new Map<Element, string[]>()
            const start = performance.now()
            const look = () => {
              for (const part of document.querySelectorAll(
                '[role="dialog"], [data-slot$="-content"], [data-slot="toast"], [role="listbox"]',
              )) {
                const { left, top, width, height } = part.getBoundingClientRect()
                const { opacity, visibility } = getComputedStyle(part)
                if (part.closest('main')) continue
                if (!part.checkVisibility() || visibility === 'hidden' || opacity === '0') continue
                const state = [left, top, width, height].map(Math.round).concat(Number(opacity)).join(' ')
                const all = states.get(part) ?? []
                if (all.at(-1) !== state) all.push(state)
                states.set(part, all)
              }
              if (performance.now() - start < 1_500) requestAnimationFrame(look)
              else resolve([...states.values()])
            }
            look()
          }),
      )
      await trigger.click()
      await expect(overlay.find(page)).toBeVisible()
      const seen = await frames
      expect(seen.length).toBeGreaterThan(0)
      // Base UI may measure it in one place and then put it in another. Sliding passes through many.
      expect.soft(seen.filter((states) => states.length > 2)).toEqual([])

      await close(page, overlay)
      expect.soft(await movements(page)).toEqual([])
    })
  }

  test('a block that would rise into view is there from the start', async ({ page }) => {
    await watchMotion(page)
    await visit(page, '/contact')
    await plantReveals(page, await build(['reveal']))
    for (const name of ['first', 'last'] as const) expect(await stateOf(page, name)).toEqual(AT_REST)
    expect(await movements(page)).toEqual([])
  })
})

test.describe('in a browser without scroll timelines', () => {
  /** The same style sheet, as a browser reads it that does not know these properties. */
  const withoutTimelines = (css: string) => css.replaceAll('animation-timeline', 'unknown-timeline')

  test.beforeEach(({ page }) =>
    page.route('**/*.css*', async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, body: withoutTimelines(await response.text()) })
    }),
  )

  for (const { path } of PAGES) {
    test(`${path} shows everything without scrolling`, async ({ page }) => {
      await visit(page, path)
      await settled(page)
      const known = await page.evaluate(() =>
        document.getAnimations().some((one) => !(one.timeline instanceof DocumentTimeline)),
      )
      expect(known, 'something still follows the scroll position').toBe(false)
      expect(await fadedText(page)).toEqual([])
    })
  }

  test('a block that would rise into view is there from the start', async ({ page }) => {
    await visit(page, '/contact')
    await plantReveals(page, withoutTimelines(await build(['reveal'])))
    for (const name of ['first', 'last'] as const) expect(await stateOf(page, name)).toEqual(AT_REST)
  })
})
