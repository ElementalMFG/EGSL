import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  contrast as contrastOf,
  hue as hueOf,
  luminance as luminanceOf,
  rgb,
  type Rgb,
} from '../tests/design/colour'
import { CONTRACT, GRADIENTS } from '../tests/design/css'
import { expectNoSidewaysScroll } from './support/layout'
import { PAGES } from './support/pages'
import { brightest, coloursAt } from './support/pixels'
import { visit } from './support/visit'

// How the site looks, measured in the browser, and every building block on the reference page: User
// Story 2, FR-007 to FR-010, FR-018 to FR-021 and FR-024 (T023, T040). What the blocks say is in
// tests/blocks/blocks.test.tsx, the contrast of every colour in tests/design/contrast.test.ts, and what
// each utility does in look-utilities.spec.ts.

const PHONE = { width: 390, height: 844 }
const WIDE = { width: 1440, height: 900 }

type Rgba = [number, number, number, number]

/** A colour of the named set, as contracts/design-tokens.md states it. */
function token(name: string): Rgba {
  const hex = CONTRACT.get(name)
  if (!hex) throw new Error(`the contract has no colour ${name}`)
  return [...rgb(hex), 255]
}

const TYPES = ['audio', 'lighting', 'staging', 'video', 'effects', 'rigging', 'other']

async function open(page: Page, path: string, size?: { width: number; height: number }) {
  if (size) await page.setViewportSize(size)
  expect((await page.goto(path))?.status(), `the answer for ${path}`).toBe(200)
}

const section = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

/** What the browser makes of CSS colours, in whatever notation it reports them. */
const painted = (page: Page, colours: string[]) =>
  page.evaluate((all) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    if (!canvas) throw new Error('no canvas')
    return all.map((colour) => {
      canvas.clearRect(0, 0, 1, 1)
      canvas.fillStyle = colour
      canvas.fillRect(0, 0, 1, 1)
      return [...canvas.getImageData(0, 0, 1, 1).data] as [number, number, number, number]
    })
  }, colours)

const same = (a: Rgba, b: Rgba) => a.every((channel, i) => Math.abs(channel - b[i]!) <= 1)

const solid = ([r, g, b]: Rgba): Rgb => [r, g, b]
const luminance = (colour: Rgba) => luminanceOf(solid(colour))
const contrast = (a: Rgba, b: Rgba) => contrastOf(solid(a), solid(b))
const hue = (colour: Rgba) => hueOf(solid(colour))

/** The colours of a gradient, in order, as the browser reports them. */
const stopsOf = (image: string) => image.match(/(?:rgba?|color|oklab|oklch|lab|lch)\([^()]*\)/g) ?? []

/** Every colour painted by a visible element or its ::before and ::after, gradients included. */
const coloursIn = (area: Locator) =>
  area.evaluate((root) => {
    const found = new Set<string>()
    for (const element of [root, ...root.querySelectorAll('*')]) {
      if (!element.checkVisibility()) continue
      for (const part of [undefined, '::before', '::after']) {
        const style = getComputedStyle(element, part)
        if (part && style.content === 'none') continue
        found.add(style.color)
        found.add(style.backgroundColor)
        if (Number.parseFloat(style.borderTopWidth) > 0) found.add(style.borderTopColor)
        for (const value of [style.backgroundImage, style.boxShadow, style.fill, style.stroke]) {
          for (const [colour] of value.matchAll(/(?:rgba?|color|oklab|oklch|lab|lch)\([^()]*\)/g)) {
            found.add(colour)
          }
        }
      }
    }
    return [...found]
  })

test.describe('on a device that prefers a light theme', () => {
  test.use({ colorScheme: 'light' })

  for (const { path } of PAGES) {
    test(`${path} is black with light text`, async ({ page }) => {
      await open(page, path)
      const body = await page.locator('body').evaluate((element) => {
        const { backgroundColor, color } = getComputedStyle(element)
        return { backgroundColor, color, scheme: getComputedStyle(document.documentElement).colorScheme }
      })
      const [background, text] = await painted(page, [body.backgroundColor, body.color])
      expect(background).toEqual(token('background'))
      expect(luminance(text!)).toBeGreaterThan(0.8)
      // Scroll bars and the browser's own parts of a form are dark too.
      expect(body.scheme).toBe('dark')
    })
  }
})

test.describe('typefaces and colours', () => {
  for (const { path } of PAGES) {
    test(`${path} is set in Inter alone, from the site itself`, async ({ page }) => {
      const elsewhere: string[] = []
      page.on('request', (request) => {
        if (request.resourceType() === 'font' && new URL(request.url()).hostname !== 'localhost') {
          elsewhere.push(request.url())
        }
      })
      await open(page, path)
      const used = await page.evaluate(async () => {
        await document.fonts.ready
        const first = (element: Element) =>
          getComputedStyle(element).fontFamily.split(',')[0]!.replace(/["']/g, '').trim()
        const heading = document.querySelector('h1')!
        return {
          other: [...document.querySelectorAll('body, body *')]
            .filter((element) => element.checkVisibility() && first(element) !== 'Inter')
            .map((element) => `${first(element)}: ${element.textContent.trim().slice(0, 40)}`),
          weight: Number(getComputedStyle(heading).fontWeight),
          loaded: [...document.fonts]
            .filter((face) => face.status === 'loaded')
            .map((face) => face.family.replace(/["']/g, ''))
            // The system typeface that stands in, in Inter's proportions, until Inter is there.
            .filter((family) => !family.endsWith('Fallback')),
        }
      })
      expect(used.other).toEqual([])
      expect([...new Set(used.loaded)]).toEqual(['Inter'])
      expect(used.weight, 'the main heading is very heavy').toBeGreaterThanOrEqual(800)
      expect(elsewhere).toEqual([])
    })

    test(`${path} has none of the old blue outside the logo picture`, async ({ page }) => {
      await open(page, path)
      const css = await coloursIn(page.locator('html'))
      const colours = await painted(page, css)
      // Between the blue of "information" and the purple of audio.
      const blue = css.filter((_, i) => {
        const degrees = hue(colours[i]!)
        return colours[i]![3] > 0 && degrees !== null && degrees > 212 && degrees < 245
      })
      expect(blue).toEqual([])
    })

    test(`${path} has gradient letters only on large text`, async ({ page }) => {
      await open(page, path)
      const letters = await page.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .filter((element) => element.checkVisibility() && element.textContent.trim())
          .filter((element) => getComputedStyle(element).backgroundClip === 'text')
          .map((element) => {
            const { backgroundImage: image, fontSize, fontWeight } = getComputedStyle(element)
            // Large text by WCAG: 18 points, or 14 points when bold.
            const large = Number.parseFloat(fontSize) >= (Number(fontWeight) >= 700 ? 18.66 : 24)
            return { text: element.textContent.trim().slice(0, 40), image, large }
          }),
      )
      expect(letters.filter(({ large }) => !large)).toEqual([])
      const ends = Object.values(GRADIENTS).map((pair) => pair.map(token))
      for (const { text, image } of letters) {
        const stops = await painted(page, stopsOf(image))
        const known = ends.some(
          (pair) => pair.length === stops.length && pair.every((end, i) => same(end, stops[i]!)),
        )
        expect(known, `"${text}" is in one of the three gradients: ${image}`).toBe(true)
      }
    })
  }

  test('links, the main button and the focus ring are neon', async ({ page }) => {
    await open(page, '/design')
    const link = await page
      .getByRole('link', { name: 'a sample link' })
      .evaluate((element) => getComputedStyle(element).color)
    const button = section(page, 'Buttons').getByRole('button', { name: 'Main', exact: true }).first()
    const { fill, text } = await button.evaluate((element) => {
      const { backgroundImage, color } = getComputedStyle(element)
      return { fill: backgroundImage, text: color }
    })
    await button.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
    const ring = await button.evaluate((element) => getComputedStyle(element).outlineColor)
    expect(await painted(page, [link, ring, text, ...stopsOf(fill)])).toEqual(
      ['neon-green', 'neon-green', 'primary-foreground', 'neon-green', 'neon-cyan'].map(token),
    )
  })
})

test.describe('the haze', () => {
  // On the public frame. The admin frame is plain black, and /design has no frame.
  const FRAMED = ['/', '/contact', '/design/frame', '/design/sign-in']
  const GLOWS = [
    { name: 'neon-purple', x: 0.2, y: 0.5 },
    { name: 'neon-green', x: 0.8, y: 0.2 },
    { name: 'neon-cyan', x: 0.4, y: 0.8 },
  ]

  /** The whole page with only its ground: nothing that stands on the haze. */
  async function ground(page: Page) {
    await page.addStyleTag({
      content: `header, footer, main > *, body > a, [data-slot], noscript { visibility: hidden !important }
        main > * *, header *, footer * { visibility: hidden !important }`,
    })
    return page.screenshot({ scale: 'css', fullPage: true })
  }

  for (const path of FRAMED) {
    test(`${path} has it once: purple left, green top right, cyan below, each at 10%`, async ({ page }) => {
      await open(page, path)
      const picture = await ground(page)
      const { width, height } = await page.evaluate(() => ({
        width: document.documentElement.clientWidth,
        height: document.documentElement.scrollHeight,
      }))
      const shown = await coloursAt(
        page,
        picture,
        GLOWS.map(({ x, y }) => [x * width, y * height]),
      )
      for (const [i, { name }] of GLOWS.entries()) {
        const colour = shown[i]!
        const own = solid(token(name))
        for (const [channel, strength] of own.entries()) {
          // Its own tenth, or a little less under the other two; never more than all three together.
          expect(colour[channel], `${name}: ${colour}`).toBeGreaterThanOrEqual(strength * 0.081 - 2)
          expect(colour[channel], `${name}: ${colour}`).toBeLessThanOrEqual(token('glow')[channel]! + 2)
        }
      }
      // Quiet text is measured on `glow`: no spot of the page may be brighter.
      const peak = await brightest(page, picture)
      expect(contrastOf(solid(token('muted-foreground')), peak), `${peak}`).toBeGreaterThanOrEqual(5.5)
    })
  }

  test('covers the page, not the window, so its colour shifts while scrolling', async ({ page }) => {
    await open(page, '/contact', { width: 1440, height: 400 })
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    expect(height).toBeGreaterThan(600)
    await ground(page)
    const at = async (top: number) => {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top)
      const [colour] = await coloursAt(page, await page.screenshot({ scale: 'css' }), [[1152, 200]])
      return colour!
    }
    const [first, last] = [await at(0), await at(height)]
    expect(Math.max(...first.map((channel, i) => Math.abs(channel - last[i]!)))).toBeGreaterThan(5)
  })
})

test.describe('sizes and shapes of the design guide', () => {
  const measure = (place: Locator, property: 'fontSize' | 'fontWeight' | 'borderTopLeftRadius') =>
    place.evaluate(
      (element, name) => Math.round(Number.parseFloat(getComputedStyle(element)[name])),
      property,
    )

  for (const { width, title, heading } of [
    { width: 1440, title: 72, heading: 38 },
    { width: 390, title: 38, heading: 24 },
  ]) {
    test(`titles are ${title} and ${heading} pixels at ${width}`, async ({ page }) => {
      await open(page, '/contact', { width, height: 900 })
      const main = page.getByRole('heading', { level: 1 })
      expect(await measure(main, 'fontSize')).toBe(title)
      expect(await measure(main, 'fontWeight')).toBe(800)
      await expect(main).toHaveCSS('text-transform', 'none')
      await open(page, '/design', { width, height: 900 })
      const second = page.getByRole('heading', { name: 'Sample section heading', exact: true })
      expect(await measure(second, 'fontSize')).toBe(heading)
      expect(await measure(second, 'fontWeight')).toBe(700)
    })
  }

  test('buttons and fields have corners of 4 pixels, cards of 6, and badges are round', async ({ page }) => {
    await open(page, '/design')
    const card = page
      .locator('[data-slot="card"]')
      .filter({ has: page.getByRole('heading', { name: 'Lights up', exact: true }) })
    const button = section(page, 'Buttons').getByRole('button', { name: 'Main', exact: true }).first()
    const field = page.getByRole('textbox', { name: 'Text field' }).first()
    expect(await measure(button, 'borderTopLeftRadius')).toBe(4)
    expect(await measure(field, 'borderTopLeftRadius')).toBe(4)
    expect(await measure(card, 'borderTopLeftRadius')).toBe(6)
    const badge = section(page, 'Badges').getByText('Outlined', { exact: true })
    expect(await measure(badge, 'borderTopLeftRadius')).toBeGreaterThanOrEqual(12)
  })
})

test.describe('depth', () => {
  test.beforeEach(({ page }) => open(page, '/design'))

  for (const name of ['Reference', 'Sample section heading']) {
    test(`the heading "${name}" runs from green to cyan`, async ({ page }) => {
      const heading = page.getByRole('heading', { name, exact: true })
      await expect(heading).toBeVisible()
      const image = await heading.evaluate(
        (element) =>
          [element, ...element.querySelectorAll('*')]
            .map((part) => getComputedStyle(part))
            .find((style) => style.backgroundClip === 'text')?.backgroundImage ?? 'none',
      )
      expect(await painted(page, stopsOf(image))).toEqual(GRADIENTS.neon.map(token))
    })
  }

  const card = (page: Page) =>
    page.locator('.card-glow').filter({ has: page.getByRole('heading', { name: 'Lights up', exact: true }) })
  const cardLink = (page: Page) => page.getByRole('link', { name: 'Open lights up', exact: true })
  const mainButton = (page: Page) =>
    section(page, 'Buttons').getByRole('button', { name: 'Main', exact: true }).first()

  /** How wide it is, and how green the ground is 5 pixels outside its left edge. */
  async function state(page: Page, element: Locator) {
    const box = await element.evaluate((node) => {
      const { left, top, width, height } = node.getBoundingClientRect()
      return { left, middle: top + height / 2, width, own: (node as HTMLElement).offsetWidth }
    })
    const [beside] = await coloursAt(page, await page.screenshot({ scale: 'css' }), [
      [box.left - 5, box.middle],
    ])
    return { grown: box.width / box.own, green: beside![1] }
  }

  for (const { name, lit, focus, by } of [
    { name: 'a card', lit: card, focus: cardLink, by: 1.02 },
    { name: 'the main button', lit: mainButton, focus: mainButton, by: 1.05 },
  ]) {
    const ways = {
      'pointed at': (page: Page) => lit(page).hover(),
      // Arriving with the Tab key, as a keyboard user does.
      'focused with the keyboard': async (page: Page) => {
        await focus(page).focus()
        await page.keyboard.press('Shift+Tab')
        await expect(focus(page)).not.toBeFocused()
        await page.keyboard.press('Tab')
        await expect(focus(page)).toBeFocused()
      },
    }
    for (const [way, light] of Object.entries(ways)) {
      for (const reducedMotion of ['no-preference', 'reduce'] as const) {
        const still = reducedMotion === 'reduce'
        test(`${name} glows${still ? ' without growing under reduced motion' : ' and grows'} when ${way}`, async ({
          page,
          isMobile,
        }) => {
          test.skip(isMobile && way === 'pointed at', 'a phone has no hover')
          await page.emulateMedia({ reducedMotion })
          await lit(page).scrollIntoViewIfNeeded()
          await page.mouse.move(0, 0)
          await expect.poll(async () => (await state(page, lit(page))).green).toBeLessThan(20)
          expect((await state(page, lit(page))).grown).toBeCloseTo(1, 2)
          await light(page)
          await expect.poll(async () => (await state(page, lit(page))).green).toBeGreaterThan(50)
          await expect.poll(async () => (await state(page, lit(page))).grown).toBeCloseTo(still ? 1 : by, 2)
        })
      }
    }
  }
})

test.describe('dialogs, drawers and drop-downs open with a spring (FR-024)', () => {
  interface Spring {
    property: string
    duration: number
    /** How far past its end it goes, as a share of the way. */
    past: number
  }

  /** Stops each movement of what opens as it starts, and follows it from beginning to end. */
  const watchSprings = (page: Page) =>
    page.evaluate(() => {
      const seen: Spring[] = []
      Object.assign(window, { springs: seen })
      document.addEventListener('transitionrun', ({ target, propertyName, pseudoElement }) => {
        if (!(target instanceof Element) || pseudoElement) return
        if (!['transform', 'translate', 'scale'].includes(propertyName)) return
        const popup = '[role="dialog"], [data-slot^="navigation-menu"]'
        if (!target.matches(popup) && !target.querySelector(popup)) return
        if (target.closest('main') && target.matches('button, a, svg')) return
        const one = target
          .getAnimations()
          .find((each) => each instanceof CSSTransition && each.transitionProperty === propertyName)
        if (!one) return
        const duration = Number(one.effect?.getComputedTiming().duration)
        one.pause()
        const at = (share: number) => {
          one.currentTime = duration * share
          const value = getComputedStyle(target).getPropertyValue(propertyName)
          return (value === 'none' ? (propertyName === 'scale' ? '1' : '0') : value)
            .split(/[\s,()]+/)
            .map(Number.parseFloat)
            .filter((part) => !Number.isNaN(part))
        }
        const start = at(0)
        const end = at(0.9999)
        const i = end.findIndex((value, j) => Math.abs(value - (start[j] ?? 0)) > 0.001)
        if (i >= 0) {
          const from = start[i] ?? 0
          const way = end[i]! - from
          const shares = Array.from({ length: 60 }, (_, step) => ((at(step / 60)[i] ?? 0) - from) / way)
          seen.push({ property: propertyName, duration, past: Math.max(...shares) - 1 })
        }
        one.currentTime = 0
        one.play()
      })
    })

  for (const { name, press, find } of [
    {
      name: 'the dialog',
      press: 'Open dialog',
      find: (page: Page) => page.getByRole('dialog', { name: 'Sample dialog' }),
    },
    {
      name: 'a drawer',
      press: 'Open right sheet',
      find: (page: Page) => page.getByRole('dialog', { name: 'Sample sheet' }),
    },
    {
      name: 'a drop-down',
      press: 'Sample one',
      find: (page: Page) => page.locator('[data-slot="navigation-menu-content"]'),
    },
  ]) {
    test(name, async ({ page }) => {
      await visit(page, '/design')
      await watchSprings(page)
      await page.getByRole('button', { name: press, exact: true }).click()
      await expect(find(page)).toBeVisible()
      const springs = await page.evaluate(() => (window as unknown as { springs: Spring[] }).springs)
      expect(springs.length, 'it moves as it opens').toBeGreaterThan(0)
      for (const { property, duration, past } of springs) {
        expect(duration, property).toBe(450)
        expect(past, `${property} goes a little past its end`).toBeGreaterThan(0.02)
        expect(past, property).toBeLessThan(0.05)
      }
    })
  }
})

test.describe('sizes', () => {
  // Nothing is measured halfway through a movement.
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  for (const { path } of PAGES) {
    test(`${path} has text of 12 pixels or more, and body text of 16`, async ({ page }) => {
      await open(page, path)
      const measured = await page.evaluate(() => {
        const size = (element: Element) => Number.parseFloat(getComputedStyle(element).fontSize)
        const texts: { text: string; size: number; badge: boolean }[] = []
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
        while (walker.nextNode()) {
          const parent = walker.currentNode.parentElement
          const text = walker.currentNode.nodeValue?.trim()
          if (!text || !parent?.checkVisibility()) continue
          // The owner's missing facts are small tags too, and go away once they are given.
          const badge = parent.closest('[data-slot="badge"]') !== null || text.startsWith('TODO(owner)')
          texts.push({ text: text.slice(0, 40), size: size(parent), badge })
        }
        // A hint below a form field is small text, not body text.
        const paragraphs = [...document.querySelectorAll('main p:not([data-slot="field-description"])')]
        const fields = [...document.querySelectorAll('input:not([aria-hidden="true"]), textarea')]
        return {
          texts,
          root: size(document.documentElement),
          body: size(document.body),
          small: [...paragraphs, ...fields]
            .filter((element) => element.checkVisibility() && size(element) < 16)
            .map((element) => `${size(element)}: ${element.textContent.slice(0, 40) || element.id}`),
        }
      })
      expect(measured.texts.length).toBeGreaterThan(0)
      expect(measured.texts.filter((text) => text.size < 12)).toEqual([])
      // The smallest size is for badges only (contracts/design-tokens.md).
      expect(measured.texts.filter((text) => text.size < 14 && !text.badge)).toEqual([])
      expect([measured.root, measured.body]).toEqual([16, 16])
      expect(measured.small).toEqual([])
    })

    test(`${path} has no control smaller than 24 by 24 pixels`, async ({ page }) => {
      await open(page, path)
      const controls = await page
        .locator(
          'a, button, input, select, textarea, summary, [role="button"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [role="combobox"]',
        )
        .evaluateAll((elements) =>
          elements.flatMap((element) => {
            const { width, height } = element.getBoundingClientRect()
            // Not shown: the native inputs behind drawn ones, and the skip link until it has focus.
            if (!element.checkVisibility() || element.closest('[aria-hidden="true"]')) return []
            if (width <= 1 && height <= 1) return []
            // WCAG 2.5.8 leaves out a link inside a sentence, which is as high as its line.
            const own = element.textContent.trim()
            const around = element.parentElement?.textContent.trim()
            if (getComputedStyle(element).display === 'inline' && own !== around) return []
            const name = element.getAttribute('aria-label') ?? (own.slice(0, 40) || element.id)
            return [{ name, width, height }]
          }),
        )
      if (path !== '/design/sign-in') expect(controls.length).toBeGreaterThan(0)
      // A hundredth of a pixel of rounding.
      expect(controls.filter(({ width, height }) => Math.min(width, height) < 23.99)).toEqual([])
    })
  }

  for (const { width, least } of [
    { width: 390, least: 44 },
    { width: 767, least: 44 },
    { width: 768, least: 40 },
    { width: 1440, least: 40 },
  ]) {
    test(`main controls are at least ${least} pixels high at ${width} pixels`, async ({ page }) => {
      await open(page, '/design', { width, height: 900 })
      const buttons = section(page, 'Buttons')
      for (const control of [
        buttons.getByRole('button', { name: 'Main', exact: true }).first(),
        buttons.getByRole('button', { name: 'Second', exact: true }).first(),
        buttons.getByRole('button', { name: 'Third', exact: true }).first(),
        page.getByRole('textbox', { name: 'Text field' }).first(),
        page.getByRole('combobox', { name: 'List' }).first(),
        page.getByRole('tab', { name: 'First' }).first(),
        section(page, 'Sample contact band').getByRole('link', { name: 'Contact us' }),
      ]) {
        await expect(control).toBeVisible()
        const height = await control.evaluate((element) => element.getBoundingClientRect().height)
        expect(height, `${control}`).toBeGreaterThanOrEqual(least)
      }
    })
  }

  test('every Tab stop on /design has a focus ring of 3:1 or more', async ({ page }) => {
    test.setTimeout(60_000)
    await open(page, '/design')
    const stops: { name: string; ring: string; drawn: boolean; behind: string }[] = []
    for (;;) {
      await page.keyboard.press('Tab')
      const stop = await page.evaluate(() => {
        const element = document.activeElement
        if (!element || element === document.body || element.hasAttribute('data-seen')) return null
        element.setAttribute('data-seen', '')
        const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(element)
        // The ring stands outside the control, on the nearest solid background.
        let behind = 'transparent'
        for (let part = element.parentElement; part && behind === 'transparent'; part = part.parentElement) {
          const { backgroundColor } = getComputedStyle(part)
          if (/^rgb\(/.test(backgroundColor)) behind = backgroundColor
        }
        const label = document.querySelector(`label[for="${element.id}"]`)
        return {
          name: (
            element.getAttribute('aria-label') ??
            (element.textContent || label?.textContent) ??
            ''
          ).trim(),
          ring: outlineColor,
          drawn: outlineStyle !== 'none' && Number.parseFloat(outlineWidth) >= 2,
          behind,
        }
      })
      if (!stop) break
      stops.push(stop)
      expect(stops.length, 'Tab never reaches the end of the page').toBeLessThan(300)
    }

    const names = stops.map(({ name }) => name)
    expect(names).toEqual(expect.arrayContaining(['Main', 'Open lights up', 'Clear filters', 'Contact us']))
    expect(stops.filter(({ drawn }) => !drawn)).toEqual([])
    const colours = await painted(
      page,
      stops.flatMap(({ ring, behind }) => [ring, behind]),
    )
    const faint = stops.filter((_, i) => {
      const ring = colours[i * 2]!
      // On a glow the weakest point is its brightest.
      return [colours[i * 2 + 1]!, token('glow')].some((under) => contrast(ring, under) < 3)
    })
    expect(faint).toEqual([])
  })
})

test.describe('the reference page', () => {
  test.beforeEach(({ page }) => open(page, '/design'))

  const PIECES: { piece: string; find: (page: Page) => Locator }[] = [
    ...['Main', 'Second', 'Third'].map((name) => ({
      piece: `button: ${name}`,
      find: (page: Page) => section(page, 'Buttons').getByRole('button', { name, exact: true }).first(),
    })),
    { piece: 'link', find: (page) => page.getByRole('link', { name: 'a sample link' }) },
    { piece: 'text field', find: (page) => page.getByRole('textbox', { name: 'Text field' }).first() },
    { piece: 'list field', find: (page) => page.getByRole('combobox', { name: 'List' }).first() },
    { piece: 'checkbox', find: (page) => page.getByRole('checkbox', { name: 'Chosen', exact: true }) },
    {
      piece: 'radio buttons',
      find: (page) => page.getByRole('radiogroup', { name: 'Radio buttons' }).first(),
    },
    { piece: 'card', find: (page) => page.getByRole('heading', { name: 'Lights up', exact: true }) },
    { piece: 'stat tile', find: (page) => page.getByRole('group', { name: 'Sample count' }) },
    { piece: 'badge', find: (page) => section(page, 'Badges').getByText('Outlined', { exact: true }) },
    { piece: 'chips', find: (page) => page.getByRole('group', { name: 'Sample filters' }) },
    { piece: 'tabs', find: (page) => page.getByRole('tablist', { name: 'Sample tabs, default' }) },
    { piece: 'accordion', find: (page) => page.getByRole('button', { name: 'First sample question?' }) },
    { piece: 'step indicator', find: (page) => page.getByRole('list', { name: 'Sample steps' }) },
    { piece: 'filter panel', find: (page) => section(page, 'Sample filter panel') },
    { piece: 'table', find: (page) => page.getByRole('table', { name: 'Sample rows' }) },
    { piece: 'empty state', find: (page) => page.getByRole('heading', { name: 'No samples found' }) },
    {
      piece: 'section heading',
      find: (page) => page.getByRole('heading', { name: 'Sample section heading' }),
    },
    { piece: 'image', find: (page) => page.getByRole('img', { name: 'Sample photo', exact: true }) },
    { piece: 'image stand-in', find: (page) => page.getByRole('img', { name: 'Sample missing photo' }) },
    { piece: 'loading placeholder', find: (page) => page.locator('[data-slot="skeleton"]').first() },
    { piece: 'contact band', find: (page) => section(page, 'Sample contact band') },
  ]
  for (const { piece, find } of PIECES) {
    test(`shows the ${piece}`, async ({ page }) => {
      await expect(find(page)).toBeVisible()
    })
  }

  test('shows the dialog and the pop-up notice', async ({ page }) => {
    await page.getByRole('button', { name: 'Open dialog' }).click()
    await expect(page.getByRole('dialog', { name: 'Sample dialog' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.getByRole('button', { name: 'Show success' }).click()
    await expect(page.getByRole('dialog', { name: 'Sample saved' })).toBeVisible()
  })

  test('shows every colour of the named set with its name', async ({ page }) => {
    const colours = section(page, 'Colours')
    await expect(colours).toBeVisible()
    const shown = await colours.evaluate((area) =>
      [...area.querySelectorAll('*')].map((element) => getComputedStyle(element).backgroundColor),
    )
    const swatches = await painted(page, [...new Set(shown)])
    for (const name of CONTRACT.keys()) {
      await expect(colours.getByText(name, { exact: true })).toBeVisible()
      expect(
        swatches.some((swatch) => same(swatch, token(name))),
        `a swatch of ${name}`,
      ).toBe(true)
    }
  })

  for (const { kind, role, word, colour } of [
    { kind: 'success', role: 'status', word: /success/i, colour: 'success' },
    { kind: 'information', role: 'status', word: /information/i, colour: 'info' },
    { kind: 'warning', role: 'alert', word: /warning/i, colour: 'warning' },
    { kind: 'error', role: 'alert', word: /error/i, colour: 'destructive' },
  ] as const) {
    test(`shows the ${kind} notice, its kind in readable words and its own colour`, async ({ page }) => {
      const notice = section(page, 'Notices').getByRole(role).filter({ hasText: word })
      await expect(notice).toBeVisible()
      // Words that only a screen reader gets are one pixel wide.
      const width = await notice
        .getByText(word)
        .first()
        .evaluate((element) => element.getBoundingClientRect().width)
      expect(width).toBeGreaterThan(20)
      const colours = await painted(page, await coloursIn(notice))
      expect(colours.some((shown) => same(shown, token(colour)))).toBe(true)
    })
  }

  test('shows each equipment type in words with its own accent', async ({ page }) => {
    const types = section(page, 'Equipment types')
    for (const type of TYPES) {
      const badge = types.locator('[data-slot="badge"]').filter({ hasText: new RegExp(type, 'i') })
      await expect(badge).toBeVisible()
      const colours = await painted(page, await coloursIn(badge))
      const own = type === 'other' ? 'muted-foreground' : `type-${type}`
      expect(colours.some((shown) => same(shown, token(own)))).toBe(true)
      // Types share colours, so only those of another colour may not appear.
      const foreign = TYPES.filter((name) => name !== 'other')
        .map((name) => token(`type-${name}`))
        .filter((accent) => !same(accent, token(own)) && colours.some((shown) => same(shown, accent)))
      expect(foreign, type).toEqual([])
    }
  })
})

test.describe('the image stand-in', () => {
  const missing = (page: Page) => page.getByRole('img', { name: 'Sample missing photo' })
  /** What takes its place: while the photo is still loading it is not broken either. */
  const standIn = (page: Page) => missing(page).and(page.locator(':not(img)'))
  const isBroken = (image: Locator) =>
    image.evaluate(
      (element) => element instanceof HTMLImageElement && element.complete && element.naturalWidth === 0,
    )

  test('takes the place of a photo that fails, and the other photo loads', async ({ page }) => {
    await open(page, '/design')
    await missing(page).scrollIntoViewIfNeeded()
    await expect(standIn(page)).toBeVisible()
    const box = await standIn(page).boundingBox()
    expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(100)

    const photo = page.getByRole('img', { name: 'Sample photo', exact: true })
    await photo.scrollIntoViewIfNeeded()
    await expect
      .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0)
  })

  test('also appears when the photo fails before the scripts have started', async ({ page }) => {
    let start = () => {}
    const started = new Promise<void>((resolve) => (start = resolve))
    await page.route(/\/_next\/static\/.*\.js/, async (route) => {
      await started
      await route.continue()
    })
    await page.goto('/design', { waitUntil: 'commit' })
    await missing(page).scrollIntoViewIfNeeded()
    await expect.poll(() => isBroken(missing(page))).toBe(true)
    start()
    await expect(standIn(page)).toBeVisible()
  })
})

test.describe('the responsive table', () => {
  const area = (page: Page) => section(page, 'Responsive table')
  const table = (page: Page) => area(page).getByRole('table', { name: 'Sample responsive table' })
  const headers = (page: Page) => table(page).getByRole('columnheader')

  /** The values of each row, as a wide screen shows them. */
  const values = (page: Page) =>
    table(page)
      .locator('tbody tr')
      .evaluateAll((rows) => rows.map((row) => [...row.children].map((cell) => cell.textContent.trim())))

  /** The words on the screen in reading order, with those that the style sheet adds. */
  const shown = (place: Locator) =>
    place.evaluate((root) => {
      const words: string[] = []
      const added = (element: Element, part: string) => {
        const { content, display } = getComputedStyle(element, part)
        if (content === 'none' || content === 'normal' || display === 'none') return
        words.push(
          content
            .replace(/attr\(([\w-]+)\)/g, (_, name: string) => element.getAttribute(name) ?? '')
            .replace(/"/g, ''),
        )
      }
      const visit = (node: Node) => {
        if (node instanceof Text) words.push(node.data)
        if (!(node instanceof Element) || !node.checkVisibility()) return
        // For screen readers only: clipped to one pixel.
        if (node.getBoundingClientRect().width <= 1) return
        added(node, '::before')
        node.childNodes.forEach(visit)
        added(node, '::after')
      }
      visit(root)
      return words.join(' ').replace(/\s+/g, ' ')
    })

  for (const width of [640, WIDE.width]) {
    test(`is a table at ${width} pixels, and its cells hold only their values`, async ({ page }) => {
      await open(page, '/design', { width, height: 900 })
      await expect(table(page)).toBeVisible()
      const names = await headers(page).allTextContents()
      expect(names.length).toBeGreaterThanOrEqual(2)
      for (let i = 0; i < names.length; i++) await expect(headers(page).nth(i)).toBeVisible()

      const rows = table(page).getByRole('row')
      const count = await rows.count()
      expect(count).toBeGreaterThanOrEqual(3)
      for (let i = 1; i < count; i++) {
        const cells = rows.nth(i).getByRole('cell').or(rows.nth(i).getByRole('rowheader'))
        await expect(cells).toHaveCount(names.length)
        for (const [j, name] of names.entries()) {
          await expect(cells.nth(j)).toBeVisible()
          expect(await shown(cells.nth(j)), `row ${i}`).not.toContain(name)
        }
      }
    })
  }

  for (const width of [639, PHONE.width, 320]) {
    test(`shows each value with its column name at ${width} pixels`, async ({ page }) => {
      await open(page, '/design', WIDE)
      const names = await headers(page).allTextContents()
      const rows = await values(page)
      expect(rows.length).toBeGreaterThanOrEqual(2)

      await page.setViewportSize({ width, height: 844 })
      const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      for (const row of rows) {
        // Name, value, name, value, in the order of the columns.
        const list = row.map((value, i) => `${escaped(names[i]!)}\\W*${escaped(value)}`).join('\\W*')
        await expect.poll(() => shown(area(page))).toMatch(new RegExp(list, 'i'))
      }
      await expectNoSidewaysScroll(page)
    })
  }

  test('scrolls sideways inside a named frame that the keyboard can reach and move', async ({ page }) => {
    await open(page, '/design', { width: 700, height: 900 })
    const frame = section(page, 'Sample wide table')
    await expect(frame).toBeVisible()
    await expect(frame.getByRole('table', { name: 'Sample wide table' })).toBeVisible()
    expect(await frame.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeGreaterThan(20)
    await expect(frame).toHaveAttribute('tabindex', '0')
    await frame.focus()
    await expect(frame).toBeFocused()
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
    await expect.poll(() => frame.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
    await expectNoSidewaysScroll(page)
  })
})

test.describe('the sign-in frame', () => {
  for (const width of [WIDE.width, PHONE.width, 320]) {
    test(`is a centred card inside the public frame at ${width} pixels`, async ({ page }) => {
      await open(page, '/design/sign-in', { width, height: 900 })
      await expect(page.getByRole('banner').getByRole('link', { name: 'Contact us' })).toBeVisible()
      await expect(
        page.getByRole('banner').getByText('TODO(owner): phone number').filter({ visible: true }),
      ).toBeVisible()
      await expect(page.getByRole('contentinfo')).toBeVisible()

      const heading = page.getByRole('main').getByRole('heading', { level: 1 })
      await expect(heading).toHaveCount(1)
      const card = await heading.evaluate((element) => {
        for (let part = element.parentElement; part && part.id !== 'main'; part = part.parentElement) {
          const { borderTopWidth } = getComputedStyle(part)
          if (Number.parseFloat(borderTopWidth) === 0) continue
          const { left, right } = part.getBoundingClientRect()
          return { left, right }
        }
        return null
      })
      if (!card) throw new Error('the heading is not on a card')
      expect(Math.abs(card.left - (width - card.right)), 'off centre').toBeLessThanOrEqual(2)
      expect(card.left).toBeGreaterThanOrEqual(8)
      expect(card.right - card.left).toBeLessThanOrEqual(560)
      await expectNoSidewaysScroll(page)
    })
  }
})
