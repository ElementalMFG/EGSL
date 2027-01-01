import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { build as bundle } from 'vite'
import { ROOT } from '../tests/design/css'
import { hold, openOverlay, OVERLAYS, type Overlay } from './support/overlays'
import { PAGES } from './support/pages'
import { largestChange, plant } from './support/pixels'
import { settled, visit } from './support/visit'

// What moves, and what does not for visitors who asked for less (T029, T054; FR-011, FR-012, FR-024, SC-007,
// research R9). The rules in the style sheet itself are checked in tests/design/contrast.test.ts.

/** Position, size and opacity. Size is `scale`: a changing width or height would lay out the page again. */
const MAY_MOVE = ['transform', 'translate', 'scale', 'rotate', 'opacity']

/** The colours of text, edges and fills may fade, within 0.3 seconds. */
const MAY_FADE = [
  'color',
  'background-color',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'outline-color',
  'text-decoration-color',
  'fill',
  'stroke',
  // The colours of a gradient fill, which Tailwind's transition-colors names too.
  '--tw-gradient-from',
  '--tw-gradient-via',
  '--tw-gradient-to',
]
const FADE = 300

/** What moves by itself for longer needs a pause button. */
const BY_ITSELF = 5_000

/** Pages with endless movement (contracts/shell.md). It waits for the button, so without one nothing would show. */
const ENDLESS = ['/', '/design/sparkle']

interface Movement {
  /** The name of the keyframes, or "transition". */
  name: string
  on: string
  properties: string[]
  /** Milliseconds from its start to its end, with the delay. */
  time: number
  /** For what follows the scroll position instead: how, and from where to where. */
  scroll?: string
}

declare global {
  interface Window {
    seenMotion: Map<string, Movement>
    /** Remembers where a control and everything inside it is. */
    rest: (control: Element) => void
    /** Whether any of it has moved since. */
    hasMoved: (control: Element) => boolean
  }
}

/** Writes down everything that is animated in any way. */
const watcher = () => {
  const seen = (window.seenMotion = new Map<string, Movement>())
  const nameOf = (element: Element | null) =>
    element
      ? `<${element.tagName.toLowerCase()} class="${(element.getAttribute('class') ?? '').slice(0, 60)}">`
      : 'nothing'
  const add = (movement: Movement) => seen.set(JSON.stringify(movement), movement)
  // Some are over within a frame.
  document.addEventListener('transitionrun', ({ target, propertyName, pseudoElement }) => {
    if (!(target instanceof Element)) return
    const { transitionProperty, transitionDuration, transitionDelay } = getComputedStyle(
      target,
      pseudoElement || undefined,
    )
    // A shorthand stands for its parts, and a short list of times starts again.
    const at = transitionProperty
      .split(', ')
      .findLastIndex((name) => name === 'all' || propertyName === name || propertyName.startsWith(`${name}-`))
    const timeOf = (list: string) => {
      const times = list.split(', ').map((time) => Number.parseFloat(time) * 1000)
      return times[Math.max(at, 0) % times.length]!
    }
    const time = Math.round(timeOf(transitionDuration) + timeOf(transitionDelay))
    add({ name: 'transition', on: nameOf(target) + pseudoElement, properties: [propertyName], time })
  })
  const look = () => {
    for (const one of document.getAnimations()) {
      // Seen above, with the time it was given: turning back halfway, it takes less.
      if (one instanceof CSSTransition) continue
      const effect = one.effect instanceof KeyframeEffect ? one.effect : null
      const end = effect?.getComputedTiming().endTime
      const properties = (effect?.getKeyframes() ?? [])
        .flatMap((frame) => Object.keys(frame))
        .filter((key) => !['offset', 'computedOffset', 'easing', 'composite'].includes(key))
        .map((key) => key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`))
      const style = effect?.target ? getComputedStyle(effect.target, effect.pseudoElement) : null
      const scroll =
        style && !(one.timeline instanceof DocumentTimeline)
          ? [
              style.animationTimingFunction,
              style.getPropertyValue('animation-range-start'),
              style.getPropertyValue('animation-range-end'),
            ].join(' ')
          : undefined
      add({
        name: one instanceof CSSAnimation ? one.animationName : 'animation',
        on: nameOf(effect?.target ?? null) + (effect?.pseudoElement ?? ''),
        properties: [...new Set(properties)],
        // What follows the scroll position has no time. JSON knows no Infinity.
        time: typeof end === 'number' ? Math.min(Math.round(end), Number.MAX_SAFE_INTEGER) : 0,
        scroll,
      })
    }
    requestAnimationFrame(look)
  }
  look()
}
/** From the first frame of the next page on. */
const watchMotion = (page: Page) => page.addInitScript(watcher)
const watchFromNow = (page: Page) => page.evaluate(watcher)

/**
 * The one decided exception: the header turns solid by switching its background in a single step, which is a
 * state and not movement. With reduced motion its line and blur, on `::before`, switch in the same way, and
 * only if they do so within the first pixel of scrolling. Their own tests are below. Nothing else may use it.
 */
const isHeaderSwitch = ({ name, on, properties, scroll }: Movement) =>
  properties.length === 1 &&
  ((name === 'header-solid' && /^<header [^>]*>$/.test(on) && properties[0] === 'background-color') ||
    (name === 'header-fade' &&
      /^<header [^>]*>::before$/.test(on) &&
      properties[0] === 'opacity' &&
      scroll === 'steps(1) 0px 1px'))

const movements = async (page: Page) =>
  (await page.evaluate(() => [...window.seenMotion.values()])).filter((one) => !isHeaderSwitch(one))

const controlsOf = (page: Page) =>
  page.locator(
    'a, button, input, textarea, [role="checkbox"], [role="radio"], .card-glow, .tile-glow, tbody tr',
  )

/** Everything a visitor does without leaving the page: scrolling, pointing and moving the focus. */
async function tryThePage(page: Page, isMobile: boolean) {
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

/** Every transition written in the style sheet that would change something else, whether seen or not. */
const wrongTransitions = (page: Page) =>
  page.evaluate(
    ({ move, fade, longest }) => {
      const wrong = new Set<string>()
      for (const element of document.querySelectorAll('body, body *')) {
        for (const part of ['', '::before', '::after']) {
          const style = getComputedStyle(element, part || undefined)
          if (part && style.content === 'none') continue
          const times = (list: string) => list.split(', ').map((time) => Number.parseFloat(time) * 1000)
          const [durations, delays] = [times(style.transitionDuration), times(style.transitionDelay)]
          style.transitionProperty.split(', ').forEach((property, i) => {
            const duration = durations[i % durations.length]!
            const time = Math.round(duration + delays[i % delays.length]!)
            if (duration === 0 || property === 'none' || move.includes(property)) return
            // The browser gives a shorthand such as border-color back as it was written.
            const colour = fade.some(
              (name) => name === property || name.replace(/-(top|right|bottom|left)/, '') === property,
            )
            if (colour && time <= longest) return
            wrong.add(
              `${property} in ${time} ms on <${element.tagName.toLowerCase()} class="${element.getAttribute('class') ?? ''}">${part}`,
            )
          })
        }
      }
      return [...wrong]
    },
    { move: MAY_MOVE, fade: MAY_FADE, longest: FADE },
  )

/** Colours may fade as an answer to the visitor, which is a transition; keyframes run by themselves. */
const isAllowed = ({ name, properties, time }: Movement) =>
  properties.every(
    (property) =>
      MAY_MOVE.includes(property) || (name === 'transition' && MAY_FADE.includes(property) && time <= FADE),
  )

const wrongMovements = async (page: Page) => (await movements(page)).filter((one) => !isAllowed(one))

const expectOnlyAllowed = async (page: Page) => {
  expect.soft(await wrongMovements(page), 'animated, but not allowed to be').toEqual([])
  expect.soft(await wrongTransitions(page), 'transitions of something else, or too slow').toEqual([])
}

/** What is moving now and goes on by itself for more than five seconds. */
const lasting = (page: Page) =>
  page.evaluate((most) => {
    const names = document.getAnimations().flatMap((one) => {
      const end = one.effect?.getComputedTiming().endTime
      if (!(one.timeline instanceof DocumentTimeline) || one.playState !== 'running') return []
      if (typeof end !== 'number' || end <= most) return []
      const target = one.effect instanceof KeyframeEffect ? one.effect.target : null
      return `${one instanceof CSSAnimation ? one.animationName : 'an animation'} on <${target?.tagName.toLowerCase()} class="${target?.getAttribute('class') ?? ''}">`
    })
    return [...new Set(names)]
  }, BY_ITSELF)

/** How long a page is watched after those five seconds: movement that rests for less than this is seen. */
const WATCH = 6_000

/**
 * A smaller change of colour, of 255, does not count: browsers draw a round corner up to 7 differently now and
 * then. The faintest movement of the site, the breathing title, changes by 22 or more while it is watched.
 */
const CLEAR_CHANGE = 16

/** Whether the page still changes its looks after five seconds, however it is drawn. */
async function keepsChanging(page: Page): Promise<boolean> {
  const look = () => page.screenshot({ fullPage: true, scale: 'css' })
  // A picture of the whole page can fetch images from further down. They must have arrived before one counts.
  await look()
  await page.waitForTimeout(BY_ITSELF)
  await page.evaluate(() =>
    Promise.all(
      [...document.images].map((image) => {
        image.loading = 'eager'
        // A broken image does not change any more either.
        return image.decode().catch(() => undefined)
      }),
    ),
  )
  const first = await look()
  const end = Date.now() + WATCH
  // Only a difference that was seen counts, so a slow machine takes longer but does not judge otherwise.
  for (let more = 0; more < 3 || Date.now() < end; more++) {
    // Uneven rests, or what flips to and fro could be in the same place in every picture.
    await page.waitForTimeout(200 + ((more * 170) % 500))
    const next = await look()
    if ((await largestChange(page, first, next)) < CLEAR_CHANGE) continue
    // So that a failure shows what moved.
    await test.info().attach('before the change', { body: first, contentType: 'image/png' })
    await test.info().attach('after the change', { body: next, contentType: 'image/png' })
    return true
  }
  return false
}

/** What moves by itself for more than five seconds, in the style sheet or drawn by a script. */
const moving = async (page: Page) => [
  ...(await lasting(page)),
  ...((await keepsChanging(page)) ? ['the picture of the page keeps changing'] : []),
]

const pauseButton = (page: Page) => page.getByRole('button', { name: /pause/i }).filter({ visible: true })

/** The same, unless one visible pause button stops it. On a page that `mustMove`, standing still is a fault too. */
async function unstoppable(page: Page, mustMove = false): Promise<string[]> {
  const before = await moving(page)
  if (before.length === 0) return mustMove ? ['nothing moves, so there is nothing to pause'] : []
  if ((await pauseButton(page).count()) !== 1) return before
  await pauseButton(page).click()
  return moving(page)
}

/** The same after everything a visitor does: a script may wait for the first scroll, focus or pointer. */
async function changesAfterUse(page: Page, isMobile: boolean): Promise<boolean> {
  await tryThePage(page, isMobile)
  return keepsChanging(page)
}

/** Text that is on the page but see-through. The halo of a title is a copy, hidden from screen readers. */
const fadedText = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((element) => element.checkVisibility() && !element.matches('script, style, noscript, option'))
      .filter((element) => !element.closest('[aria-hidden="true"]'))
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

/**
 * Which of these move or grow, or have a part that does, when they are pointed at, pressed or focused.
 * The reference page has over a hundred of them, so each takes as few trips to the browser as it can.
 */
async function restless(page: Page, controls: Locator): Promise<string[]> {
  /**
   * Boxes to a tenth of a pixel, and turns, which can leave a box as it was. An arrow that is turned over
   * because the menu of its control has opened shows a state, so then only the boxes count.
   */
  await page.evaluate(() => {
    const placesIn = (control: Element) => {
      const open = control.getAttribute('aria-expanded') === 'true'
      return [control, ...control.querySelectorAll('*')].map((part) => {
        const { left, top, width, height } = part.getBoundingClientRect()
        const turns = ['', '::before', '::after'].map((layer) => {
          const { transform, translate, scale, rotate } = getComputedStyle(part, layer || undefined)
          return [transform, translate, scale, rotate].join()
        })
        return {
          box: [left, top, width, height].map((side) => side.toFixed(1)).join(),
          turns: open ? null : turns.join(),
        }
      })
    }
    let before: ReturnType<typeof placesIn> = []
    window.rest = (control) => (before = placesIn(control))
    window.hasMoved = (control) => {
      const after = placesIn(control)
      if (after.length !== before.length) return true
      return after.some(({ box, turns }, i) => {
        const was = before[i]!
        return box !== was.box || (turns !== null && was.turns !== null && turns !== was.turns)
      })
    }
  })
  const usable = await controls.evaluateAll((all) =>
    all.flatMap((element, i) => {
      // The link to the main content is clipped away until it has the focus: it appears, it does not move.
      const seen = element.checkVisibility() && getComputedStyle(element).clipPath === 'none'
      element.setAttribute('data-control', String(i))
      return seen && !element.matches(':disabled, [aria-disabled="true"]') ? [i] : []
    }),
  )
  /** Brings it to the middle of the window, remembers its place, and gives a point on its first line. */
  const find = (control: Locator) =>
    control.evaluate((element) => {
      element.scrollIntoView({ block: 'center', behavior: 'instant' })
      window.rest(element)
      const line = element.getClientRects()[0] ?? new DOMRect()
      return {
        point: { x: line.left + line.width / 2, y: line.top + line.height / 2 },
        name: `"${element.textContent.trim().slice(0, 40)}"`,
      }
    })
  const hasMoved = (control: Locator) => control.evaluate((element) => window.hasMoved(element))
  const moved: string[] = []
  for (const i of usable) {
    const control = page.locator(`[data-control="${i}"]`)
    const { point, name } = await find(control)
    await page.mouse.move(point.x, point.y)
    if (await hasMoved(control)) moved.push(`${name} when pointed at`)
    await page.mouse.down()
    if (await hasMoved(control)) moved.push(`${name} when pressed`)
    // Letting go elsewhere presses nothing.
    await page.mouse.move(0, 0)
    await page.mouse.up()
  }
  // After a key, a focus given by a script shows as it does for the Tab key.
  await page.keyboard.press('Shift')
  const focused = await controls.evaluateAll((all, usable) => {
    return all.flatMap((element) => {
      if (!(element instanceof HTMLElement) || !usable.includes(Number(element.dataset.control))) return []
      // A list may bring an item into view when it gets the focus: that is scrolling, so it is done before.
      element.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      window.rest(element)
      element.focus({ preventScroll: true })
      const moved = window.hasMoved(element)
      element.blur()
      return !moved ? [] : [`"${element.textContent.trim().slice(0, 40)}" when focused`]
    })
  }, usable)
  return moved.concat(focused)
}

/** The real <Reveal>, bundled for the browser, which puts these lists into #lists. */
let revealScript: Promise<string> | undefined
const bundleReveal = async () => {
  const entry = '\0reveal-sample'
  const result = await bundle({
    configFile: false,
    root: ROOT,
    logLevel: 'error',
    define: { 'process.env.NODE_ENV': '"production"' },
    resolve: { alias: { '@': ROOT } },
    plugins: [
      {
        name: 'reveal-sample',
        resolveId: (id) => (id === entry ? id : undefined),
        load: (id) =>
          id === entry
            ? `import { createElement as h } from 'react'
               import { createRoot } from 'react-dom/client'
               import { Reveal } from ${JSON.stringify(join(ROOT, 'components/effects/reveal.tsx'))}
               const list = (name) => h(Reveal, { as: 'ul', className: name, key: name },
                 [1, 2, 3].map((i) => h('li', { key: i }, name + ' item ' + i)))
               createRoot(document.getElementById('lists')).render(['top', 'middle', 'end'].map(list))`
            : undefined,
      },
    ],
    build: { write: false, minify: false, rollupOptions: { input: entry, output: { format: 'iife' } } },
  })
  const [output] = [result].flat()
  if (!output || !('output' in output)) throw new Error('nothing was bundled')
  return output.output[0].code
}

/** Three lists that rise: one on the first screen, one far below it, and one that ends the page. */
async function showLists(page: Page) {
  await plant(
    page,
    'reveal',
    '<style>ul { margin: 0 } .middle, .end { margin-top: 1500px !important }</style><h1>Lists</h1><div id="lists"></div>',
  )
  await page.addScriptTag({ content: await (revealScript ??= bundleReveal()) })
  await expect(page.locator('#lists li')).toHaveCount(9)
}
const listState = (page: Page, name: 'top' | 'middle' | 'end') =>
  page.locator(`#lists .${name}`).evaluate((list) => ({
    mark: list.getAttribute('data-reveal'),
    atRest: [...list.children].map((item) => {
      const { opacity, transform } = getComputedStyle(item)
      return opacity === '1' && ['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(transform)
    }),
  }))
const AT_REST = [true, true, true]

test.describe('for everyone', () => {
  for (const { path } of PAGES) {
    test(`${path} moves only position, size and opacity, and fades colours in 0.3 seconds`, async ({
      page,
      isMobile,
    }) => {
      test.setTimeout(60_000)
      await watchMotion(page)
      await visit(page, path)
      await tryThePage(page, isMobile)
      await expectOnlyAllowed(page)
    })

    test(`${path} has a pause button for whatever moves for more than five seconds`, async ({ page }) => {
      test.setTimeout(60_000)
      await visit(page, path)
      const endless = ENDLESS.includes(path)
      if (endless) await expect(pauseButton(page)).toHaveCount(1)
      expect(await unstoppable(page, endless)).toEqual([])
    })

    test(`${path} hides only lists that wait below the screen, and each of them rises`, async ({ page }) => {
      await visit(page, path)
      const waiting = page.locator('[data-reveal="waiting"]')
      const hidden = await waiting.locator(':scope > *').allTextContents()
      const faded = await fadedText(page)
      expect(faded.filter((text) => !hidden.some((item) => item.includes(text)))).toEqual([])
      while ((await waiting.count()) > 0) {
        const left = await waiting.count()
        await waiting.first().evaluate((list) => list.scrollIntoView({ block: 'center' }))
        await expect.poll(() => waiting.count(), 'a list that never rises').toBeLessThan(left)
      }
      await settled(page)
      expect(await fadedText(page)).toEqual([])
    })
  }

  for (const overlay of OVERLAYS) {
    test(`${overlay.name} opens and closes by position, size and opacity`, async ({ page }) => {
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

  test('<Reveal> hides a list below the screen, lets it rise once it is seen, and then leaves it', async ({
    page,
  }) => {
    await showLists(page)
    // What is there from the start never waits.
    expect(await listState(page, 'top')).toEqual({ mark: null, atRest: AT_REST })
    for (const name of ['middle', 'end'] as const) {
      await expect
        .poll(() => listState(page, name))
        .toEqual({ mark: 'waiting', atRest: [false, false, false] })
    }
    for (const name of ['middle', 'end'] as const) {
      await page.locator(`#lists .${name}`).evaluate((list) => list.scrollIntoView({ block: 'center' }))
      await expect.poll(() => listState(page, name)).toEqual({ mark: 'shown', atRest: AT_REST })
    }
    // Back to the top and down again: it is simply there.
    await page.evaluate(() => window.scrollTo(0, 0))
    await settled(page)
    await watchFromNow(page)
    await page.locator('#lists .middle').evaluate((list) => list.scrollIntoView({ block: 'center' }))
    await settled(page)
    expect(await listState(page, 'middle')).toEqual({ mark: 'shown', atRest: AT_REST })
    expect(await movements(page)).toEqual([])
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
      await tryThePage(page, isMobile)
      expect.soft(await movements(page)).toEqual([])
    })

    test(`${path} has nothing that a script moves, also after it is used`, async ({ page, isMobile }) => {
      test.setTimeout(60_000)
      await visit(page, path)
      expect(await changesAfterUse(page, isMobile)).toBe(false)
    })

    test(`${path} neither moves nor grows when pointed at, pressed or focused`, async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, 'a phone has no pointer')
      test.setTimeout(60_000)
      await visit(page, path)
      expect(await restless(page, controlsOf(page))).toEqual([])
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
      await hold(page, overlay)
      const seen = await frames
      expect(seen.length).toBeGreaterThan(0)
      // Base UI may measure it in one place and then put it in another. Sliding passes through many.
      expect.soft(seen.filter((states) => states.length > 2)).toEqual([])

      await close(page, overlay)
      expect.soft(await movements(page)).toEqual([])
    })
  }

  test('the line of the header switches in one step at the first pixel', async ({ page }) => {
    await watchMotion(page)
    await visit(page, '/contact')
    const seen: string[] = []
    for (const top of [0, 1, 2, 5, 20, 64, 200, 0]) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top)
      await page.waitForTimeout(50)
      seen.push(
        await page.getByRole('banner').evaluate((element) => getComputedStyle(element, '::before').opacity),
      )
    }
    expect(seen).toEqual(['0', '1', '1', '1', '1', '1', '1', '0'])
    expect(await movements(page)).toEqual([])
  })

  for (const { what, timing, range } of [
    { what: 'gradually', timing: 'linear', range: '0px 4rem' },
    { what: 'gradually within the first pixel', timing: 'linear', range: '0px 1px' },
    { what: 'in one step, but further down', timing: 'steps(1, jump-end)', range: '0px 4rem' },
    { what: 'in several steps', timing: 'steps(4, jump-end)', range: '0px 1px' },
  ]) {
    test(`the check itself: a line of the header that appears ${what} is named`, async ({ page }) => {
      await visit(page, '/contact')
      // Of two important rules, the one in the earlier layer wins.
      await page.addStyleTag({
        content: `@layer theme { header::before {
          animation-timing-function: ${timing} !important; animation-range: ${range} !important } }`,
      })
      await watchFromNow(page)
      await expect
        .poll(async () => (await movements(page)).map(({ name, on }) => `${name} ${on.replace(/ .*>/, '>')}`))
        .toEqual(['header-fade <header>::before'])
    })
  }

  test('<Reveal> hides nothing', async ({ page }) => {
    await showLists(page)
    await page.waitForTimeout(100)
    for (const name of ['top', 'middle', 'end'] as const) {
      expect(await listState(page, name)).toEqual({ mark: null, atRest: AT_REST })
    }
    expect(await lasting(page)).toEqual([])
  })
})

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false })

  for (const { path } of PAGES) {
    test(`${path} shows everything, and nothing moves for ever`, async ({ page }) => {
      const failed = ['/design/faults/page', '/design/admin/fault'].includes(path)
      test.skip(failed, 'Next.js sends a failed page empty; only scripts fill it')
      expect((await page.goto(path))?.status()).toBe(200)
      await expect(page.locator('h1').first()).toBeVisible()
      // Not settled(): it needs scripts itself.
      await expect.poll(() => fadedText(page)).toEqual([])
      expect(await lasting(page)).toEqual([])
    })
  }
})

test('the header is dark from the start in a browser without scroll timelines', async ({ page }) => {
  // The same style sheet, as a browser reads it that does not know this property.
  await page.route('**/*.css*', async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replaceAll('animation-timeline', 'unknown-timeline')
    await route.fulfill({ response, body })
  })
  await visit(page, '/contact')
  const header = page.getByRole('banner')
  const strength = () =>
    header.evaluate((element) => /[\d.]+(?=\)$)/.exec(getComputedStyle(element).backgroundColor)?.[0])
  expect(await strength()).toBe('0.8')
})

test.describe('the check itself', () => {
  /** Two tests look at a page five times, for five to eleven seconds each. */
  const FIVE_WATCHES = 90_000

  /** Buttons with styles of their own on a real page. */
  async function plantButtons(page: Page, css: Record<string, string>) {
    await visit(page, '/contact')
    await page.addStyleTag({ content: Object.values(css).join('\n') })
    await page.locator('h1').evaluate((heading, names) => {
      for (const name of names) {
        const button = document.createElement('button')
        button.id = name
        button.className = `planted ${name}`
        button.textContent = name
        heading.after(button)
      }
    }, Object.keys(css))
  }

  test('names a glow that is animated, a slow colour and colours that move by themselves', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'a phone has no pointer')
    await watchMotion(page)
    const change = (name: string, how: string, to: string) =>
      `.${name} { transition: ${how} } .${name}:hover { ${to} }`
    const css = {
      shadow: change('shadow', 'box-shadow 0.2s', 'box-shadow: 0 0 20px red'),
      filter: change('filter', 'filter 0.2s', 'filter: blur(1px)'),
      wider: `.wider { width: 90px } ${change('wider', 'width 0.2s', 'width: 99px')}`,
      anything: change('anything', 'all 0.2s', 'color: red'),
      slow: change('slow', 'color 0.31s', 'color: red'),
      late: change('late', 'background-color 0.2s 0.2s', 'background-color: red'),
      blinking: '@keyframes blinking { to { color: red } } .blinking { animation: blinking 0.2s 3 }',
      good: change(
        'good',
        'color 0.3s, border-color 0.3s, scale 0.45s',
        'color: red; border-color: red; scale: 1.05',
      ),
    }
    await plantButtons(page, css)
    for (const button of await page.locator('.planted').all()) {
      await button.hover({ force: true })
      await page.waitForTimeout(100)
    }
    const named = (lines: string[]) =>
      Object.keys(css).filter((name) => lines.some((line) => line.includes(`planted ${name}`)))
    expect(named((await wrongMovements(page)).map(({ on }) => on))).toEqual([
      'shadow',
      'filter',
      'wider',
      'slow',
      'late',
      'blinking',
    ])
    expect(named(await wrongTransitions(page))).toEqual([
      'shadow',
      'filter',
      'wider',
      'anything',
      'slow',
      'late',
    ])
  })

  test('names endless movement without a pause button, or with one that does nothing', async ({ page }) => {
    test.setTimeout(FIVE_WATCHES)
    const spin = '@keyframes spin-planted { to { rotate: 1turn } }'
    await plantButtons(page, {
      endless: `${spin} .endless { animation: spin-planted 1s infinite }`,
      long: '.long { animation: spin-planted 1s 600 }',
      short: '.short { animation: spin-planted 1s 2 }',
    })
    const planted = [
      expect.stringContaining('planted endless'),
      expect.stringContaining('planted long'),
      expect.stringContaining('keeps changing'),
    ]
    const sorted = async () => (await unstoppable(page)).toSorted()
    expect(await sorted(), 'without a button').toEqual(planted)
    await page.locator('h1').evaluate((heading) => {
      const pause = document.createElement('button')
      pause.id = 'pause'
      pause.textContent = 'Pause the effects'
      heading.after(pause)
    })
    expect(await sorted(), 'with a dead button').toEqual(planted)
    await page.locator('#pause').evaluate((pause) => {
      pause.addEventListener('click', () => {
        for (const one of document.getAnimations()) one.pause()
      })
    })
    expect(await sorted(), 'with a button that works').toEqual([])
  })

  test('names movement that a script draws, until a button stops it', async ({ page }) => {
    test.setTimeout(FIVE_WATCHES)
    await visit(page, '/contact')
    await page.locator('h1').evaluate((heading) => {
      heading.insertAdjacentHTML('afterend', '<canvas width="60" height="20"></canvas><button>Pause</button>')
      const canvas = document.querySelector('canvas')!
      const button = canvas.nextElementSibling as HTMLButtonElement
      button.hidden = true
      let paused = false
      button.addEventListener('click', () => (paused = button.dataset.works === 'yes'))
      const draw = (now: number) => {
        const brush = canvas.getContext('2d')!
        brush.fillStyle = '#0f8'
        if (!paused) {
          brush.clearRect(0, 0, 60, 20)
          brush.fillRect((now / 20) % 50, 5, 10, 10)
        }
        requestAnimationFrame(draw)
      }
      requestAnimationFrame(draw)
    })
    const button = page.locator('canvas + button')
    expect(await unstoppable(page), 'without a button').not.toEqual([])
    await button.evaluate((element: HTMLButtonElement) => (element.hidden = false))
    expect(await unstoppable(page), 'with a dead button').not.toEqual([])
    await button.evaluate((element) => element.setAttribute('data-works', 'yes'))
    expect(await unstoppable(page), 'with a button that works').toEqual([])
  })

  test('names a picture that steps on now and then, and has time for a still one on a slow machine', async ({
    page,
  }) => {
    // Its slow pictures alone take about 15 seconds.
    test.setTimeout(60_000)
    await visit(page, '/contact')
    const quick = page.screenshot.bind(page)
    page.screenshot = async (options) => {
      await page.waitForTimeout(2_900)
      return quick(options)
    }
    expect(await keepsChanging(page), 'a still page').toBe(false)
    page.screenshot = quick
    await page.locator('h1').evaluate((heading) => {
      heading.insertAdjacentHTML(
        'afterend',
        '<div id="box" style="width:9px;height:9px;background:red"></div>',
      )
      const box = document.querySelector<HTMLElement>('#box')!
      let steps = 0
      setInterval(() => (box.style.marginLeft = `${++steps * 10}px`), 2_000)
    })
    expect(await keepsChanging(page), 'a box that steps every 2 seconds').toBe(true)
  })

  test('names a slow fade, but not a corner that is drawn a little differently', async ({ page }) => {
    test.setTimeout(FIVE_WATCHES)
    await visit(page, '/contact')
    await page.locator('h1').evaluate((heading) => {
      heading.insertAdjacentHTML('afterend', '<i id="box" style="width:9px;height:9px;background:#000"></i>')
      const box = document.querySelector<HTMLElement>('#box')!
      box.style.display = 'block'
      let drawn = 0
      // The most that was seen: 7 of 255.
      setInterval(() => (box.style.background = ++drawn % 2 ? '#070707' : '#000'), 300)
    })
    expect(await keepsChanging(page), 'a corner').toBe(false)
    await page.locator('#box').evaluate((box) => {
      const fading = box.cloneNode() as HTMLElement
      fading.style.background = '#fff'
      box.after(fading)
      fading.animate({ opacity: [1, 0] }, { duration: 40_000, direction: 'alternate', iterations: Infinity })
    })
    expect(await keepsChanging(page), 'a fade of 40 seconds').toBe(true)
  })

  test('does not take an image that arrives late for movement', async ({ page }) => {
    test.setTimeout(60_000)
    let late = 0
    await page.route('**/_next/image*', async (route) => {
      late++
      // Longer than the wait before the first picture that counts.
      await new Promise((resolve) => setTimeout(resolve, BY_ITSELF + 1_500))
      await route.continue()
    })
    await visit(page, '/design/faults/page')
    expect(await keepsChanging(page)).toBe(false)
    expect(late, 'images that came late').toBeGreaterThan(0)
  })

  test('names a picture that flips to and fro in step with the pictures taken of it', async ({ page }) => {
    await visit(page, '/contact')
    await page.locator('h1').evaluate((heading) => {
      heading.insertAdjacentHTML(
        'afterend',
        '<div id="box" style="width:9px;height:9px;background:red"></div>',
      )
    })
    // The time is counted, not taken from the clock, so a loaded machine cannot bring the two out of step. A
    // picture takes 700 ms and the box flips every 500, so with steady rests of 300 ms all would look alike.
    let time = 0
    const [quick, rest] = [page.screenshot.bind(page), page.waitForTimeout.bind(page)]
    page.waitForTimeout = async (span) => {
      time += span
      await rest(span / 10)
    }
    page.screenshot = async (options) => {
      time += 700
      await page
        .locator('#box')
        .evaluate((box, left) => (box.style.marginLeft = left), time % 1_000 < 500 ? '40px' : '0px')
      return quick(options)
    }
    expect(await keepsChanging(page)).toBe(true)
  })

  test('names text that is see-through, but not the halo of a title', async ({ page }) => {
    await visit(page, '/contact')
    await page.locator('h1').evaluate((heading) => {
      heading.insertAdjacentHTML(
        'afterend',
        '<div style="opacity:0"><p>Planted list</p></div><p style="opacity:0.5">Planted text</p><p aria-hidden="true" style="opacity:0.7">Planted halo</p>',
      )
    })
    expect(await fadedText(page)).toEqual(['Planted list', 'Planted text'])
  })

  test.describe('with reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })

    test('names movement that a script starts at the first scroll', async ({ page, isMobile }) => {
      test.setTimeout(60_000)
      await visit(page, '/contact')
      await page.locator('h1').evaluate((heading) => {
        heading.insertAdjacentHTML(
          'afterend',
          '<div id="box" style="width:9px;height:9px;background:red"></div>',
        )
        const box = document.querySelector<HTMLElement>('#box')!
        let steps = 0
        const move = () => setInterval(() => (box.style.marginLeft = `${++steps * 5}px`), 500)
        window.addEventListener('scroll', move, { once: true })
      })
      expect(await changesAfterUse(page, isMobile)).toBe(true)
    })

    test('names what still grows, moves or is pushed down', async ({ page, isMobile }) => {
      test.skip(isMobile, 'a phone has no pointer')
      await plantButtons(page, {
        pointed: '.pointed:hover { scale: 1.02 }',
        pressed: '.pressed:active { translate: 0 1px }',
        focused: '.focused:focus-visible { scale: 1.02 }',
        lit: '.lit:hover, .lit:focus-visible { color: red; box-shadow: 0 0 20px red }',
        // The tile of the logo inside its link; a square looks the same after a quarter turn.
        logo: '.logo i { display: inline-block; width: 9px; height: 9px } .logo:hover i { scale: 1.5; rotate: 20deg }',
        turned:
          '.turned i { display: inline-block; width: 9px; height: 9px } .turned:hover i { rotate: 90deg }',
      })
      await page
        .locator('.planted:is(.logo, .turned)')
        .evaluateAll((all) => all.forEach((one) => one.prepend(document.createElement('i'))))
      expect((await restless(page, page.locator('.planted'))).toSorted()).toEqual([
        '"focused" when focused',
        '"logo" when pointed at',
        '"logo" when pressed',
        '"pointed" when pointed at',
        '"pointed" when pressed',
        '"pressed" when pressed',
        '"turned" when pointed at',
        '"turned" when pressed',
      ])
    })

    test('names what grows in a list, but not that the list scrolls to it', async ({ page, isMobile }) => {
      test.skip(isMobile, 'a phone has no pointer')
      await plantButtons(page, {
        still: '.still { display: block; height: 40px }',
        grows: '.grows { display: block; height: 40px } .grows:focus-visible { scale: 1.02 }',
      })
      // Both are half hidden when the other one has been scrolled to.
      await page.locator('h1').evaluate((heading) => {
        const list = document.createElement('div')
        list.style.cssText = 'height: 60px; overflow-y: auto'
        list.append(...document.querySelectorAll('.planted'))
        list.addEventListener('focusin', ({ target }) => {
          if (target instanceof Element) target.scrollIntoView({ block: 'nearest', behavior: 'instant' })
        })
        heading.after(list)
      })
      expect(await restless(page, page.locator('.planted'))).toEqual(['"grows" when focused'])
    })
  })
})
