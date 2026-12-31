import { expect, test, type Locator, type Page } from '@playwright/test'
import { declarations, read } from '../tests/design/css'
import { expectNoSidewaysScroll } from './support/layout'
import { PAGES } from './support/pages'

// How the site looks, measured in the browser, and every building block on the reference page: User
// Story 2, FR-007 to FR-010 and FR-018 to FR-021 (T023). What the blocks say is in
// tests/blocks/blocks.test.tsx, and the contrast of every colour in tests/design/contrast.test.ts.

const PHONE = { width: 390, height: 844 }
const WIDE = { width: 1440, height: 900 }

type Rgba = [number, number, number, number]

/** The colours of the named set, as written in app/globals.css. */
const TOKENS = new Map(
  declarations(read('app/globals.css'))
    .filter(({ path, value }) => path.join() === ':root' && /^#[0-9a-f]{6}$/i.test(value))
    .map(({ property, value }) => [property.slice(2), value]),
)
function token(name: string): Rgba {
  const hex = TOKENS.get(name)
  if (!hex) throw new Error(`app/globals.css has no colour ${name}`)
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).concat(255) as Rgba
}

const TYPES = ['audio', 'lighting', 'staging', 'video', 'effects', 'other']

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

function luminance([r, g, b]: Rgba): number {
  const [red, green, blue] = [r, g, b].map((channel) => {
    const share = channel / 255
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!
}

function contrast(a: Rgba, b: Rgba): number {
  const [dark, light] = [luminance(a), luminance(b)].toSorted((x, y) => x - y)
  return (light! + 0.05) / (dark! + 0.05)
}

/** The hue in degrees, or null for a colour too grey to have one. */
function hue([r, g, b]: Rgba): number | null {
  const max = Math.max(r, g, b)
  const range = max - Math.min(r, g, b)
  if (range < 40) return null
  const sixth = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4
  return sixth * 60
}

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
    test(`${path} is near-black with light text`, async ({ page }) => {
      await open(page, path)
      const body = await page.locator('body').evaluate((element) => {
        const { backgroundColor, color } = getComputedStyle(element)
        return { backgroundColor, color, scheme: getComputedStyle(document.documentElement).colorScheme }
      })
      const [background, text] = await painted(page, [body.backgroundColor, body.color])
      expect(background![3]).toBe(255)
      expect(luminance(background!)).toBeLessThan(0.01)
      expect(luminance(text!)).toBeGreaterThan(0.8)
      // Scroll bars and the browser's own parts of a form are dark too.
      expect(body.scheme).toBe('dark')
    })
  }
})

test.describe('typefaces and colours', () => {
  for (const { path } of PAGES) {
    test(`${path} has Orbitron headings and Inter text, from the site itself`, async ({ page }) => {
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
        const wrong = (selector: string, font: string) =>
          [...document.querySelectorAll(selector)]
            .filter((element) => element.checkVisibility() && first(element) !== font)
            .map((element) => `${first(element)}: ${element.textContent.trim().slice(0, 40)}`)
        return {
          headings: wrong('h1, h2, h3', 'Orbitron'),
          text: wrong('body, p, td, th, label, button, input, textarea', 'Inter'),
          capitals: getComputedStyle(document.querySelector('h1')!).textTransform,
          loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
        }
      })
      expect(used.headings).toEqual([])
      expect(used.text).toEqual([])
      expect(used.capitals).toBe('uppercase')
      expect(used.loaded.map((family) => family.replace(/["']/g, ''))).toEqual(
        expect.arrayContaining(['Orbitron', 'Inter']),
      )
      expect(elsewhere).toEqual([])
    })

    test(`${path} has no green, except for success on the reference page`, async ({ page }) => {
      await open(page, path)
      const css = await coloursIn(page.locator('body'))
      const colours = await painted(page, css)
      const green = css.filter((_, i) => {
        const degrees = hue(colours[i]!)
        if (colours[i]![3] === 0 || degrees === null || degrees < 75 || degrees > 165) return false
        return !(path === '/design' && same(colours[i]!, token('success')))
      })
      expect(green).toEqual([])
    })
  }

  test("links, the main button and the focus ring are in the logo's blue", async ({ page }) => {
    await open(page, '/design')
    const link = await page
      .getByRole('link', { name: 'a sample link' })
      .evaluate((element) => getComputedStyle(element).color)
    const button = await section(page, 'Buttons')
      .getByRole('button', { name: 'Main', exact: true })
      .first()
      .evaluate((element) => getComputedStyle(element).backgroundImage)
    const fill = button.match(/(?:rgba?|color|oklab|oklch|lab|lch)\([^()]*\)/g) ?? []
    expect(fill.length, `a gradient: ${button}`).toBeGreaterThanOrEqual(2)
    const logo = hue(token('brand-deep'))!
    for (const colour of [...(await painted(page, [link, ...fill])), token('ring')]) {
      expect(Math.abs((hue(colour) ?? 0) - logo), `rgb(${colour.join(' ')})`).toBeLessThanOrEqual(15)
    }
  })
})

test.describe('depth', () => {
  test.beforeEach(({ page }) => open(page, '/design'))

  for (const name of ['Reference', 'Sample section heading']) {
    test(`the heading "${name}" is a gradient`, async ({ page }) => {
      const heading = page.getByRole('heading', { name, exact: true })
      await expect(heading).toBeVisible()
      const gradients = await heading.evaluate(
        (element) =>
          [element, ...element.querySelectorAll('*')].filter((part) => {
            const style = getComputedStyle(part)
            return style.backgroundClip === 'text' && style.backgroundImage.includes('gradient(')
          }).length,
      )
      expect(gradients).toBeGreaterThan(0)
    })
  }

  for (const { name, find } of [
    { name: 'the main heading', find: (page: Page) => page.getByRole('heading', { level: 1 }) },
    { name: 'the contact band', find: (page: Page) => section(page, 'Sample contact band') },
  ]) {
    test(`a soft glow lies behind ${name}`, async ({ page }) => {
      const place = find(page)
      await expect(place).toBeVisible()
      const glows = await place.evaluate((element) => {
        const found: string[] = []
        for (let part: Element | null = element; part && part !== document.body; part = part.parentElement) {
          for (const layer of [undefined, '::before', '::after']) {
            const { backgroundImage } = getComputedStyle(part, layer)
            if (/radial-gradient|conic-gradient/.test(backgroundImage)) found.push(backgroundImage)
          }
        }
        return found
      })
      expect(glows).not.toEqual([])
    })
  }

  const card = (page: Page) =>
    page.locator('.card-glow').filter({ has: page.getByRole('heading', { name: 'Lights up', exact: true }) })
  const cardLink = (page: Page) => page.getByRole('link', { name: 'Open lights up', exact: true })
  const mainButton = (page: Page) =>
    section(page, 'Buttons').getByRole('button', { name: 'Main', exact: true }).first()

  /** The light is a layer of its own, so that only its opacity changes (FR-011). */
  const light = (element: Locator) =>
    element.evaluate((node) => {
      const { opacity, boxShadow } = getComputedStyle(node, '::before')
      return boxShadow === 'none' ? 'no light' : Number(opacity)
    })

  for (const { name, lit, focus } of [
    { name: 'a card', lit: card, focus: cardLink },
    { name: 'the main button', lit: mainButton, focus: mainButton },
  ]) {
    test(`${name} lights up when pointed at`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'a phone has no hover')
      await expect.poll(() => light(lit(page))).toBe(0)
      await lit(page).hover()
      await expect.poll(() => light(lit(page))).toBe(1)
    })

    test(`${name} lights up on keyboard focus`, async ({ page }) => {
      await expect.poll(() => light(lit(page))).toBe(0)
      // Arriving with the Tab key, as a keyboard user does.
      await focus(page).focus()
      await page.keyboard.press('Shift+Tab')
      await expect(focus(page)).not.toBeFocused()
      await expect.poll(() => light(lit(page))).toBe(0)
      await page.keyboard.press('Tab')
      await expect(focus(page)).toBeFocused()
      await expect.poll(() => light(lit(page))).toBe(1)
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
    expect(TOKENS.size).toBeGreaterThan(20)
    for (const name of TOKENS.keys()) {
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
      const accents = TYPES.filter(
        (name) => name !== 'other' && colours.some((shown) => same(shown, token(`type-${name}`))),
      )
      expect(accents, type).toEqual(type === 'other' ? [] : [type])
    }
  })

  test('sets the number of a stat tile in the text typeface', async ({ page }) => {
    const number = page.getByRole('group', { name: 'Sample count' }).getByText(/^\d/)
    await expect(number).toBeVisible()
    expect(await number.evaluate((element) => getComputedStyle(element).fontFamily)).toMatch(/^"?Inter/)
  })
})

test.describe('the image stand-in', () => {
  const missing = (page: Page) => page.getByRole('img', { name: 'Sample missing photo' })
  const isBroken = (image: Locator) =>
    image.evaluate(
      (element) => element instanceof HTMLImageElement && element.complete && element.naturalWidth === 0,
    )

  test('takes the place of a photo that fails, and the other photo loads', async ({ page }) => {
    await open(page, '/design')
    await missing(page).scrollIntoViewIfNeeded()
    await expect.poll(() => isBroken(missing(page))).toBe(false)
    const box = await missing(page).boundingBox()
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
    await expect.poll(() => isBroken(missing(page))).toBe(false)
    await expect(missing(page)).toBeVisible()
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
