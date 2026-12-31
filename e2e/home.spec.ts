import { expect, test, type Locator, type Page } from '@playwright/test'
import { contrast, hue, luminance, rgb, type Rgb } from '../tests/design/colour'
import { CONTRACT } from '../tests/design/css'
import { claimsIn } from '../tests/home/old-claims'
import { brightest, coloursAt, lettering, plant } from './support/pixels'
import { settled, visit } from './support/visit'

// The home page as a visitor sees it, and what is left of the framework's starter (T040, T048; FR-017, US2
// scenario 8, SC-012). What the server sends is in tests/home/. The sparkle and its pause button are in
// sparkle.spec.ts, the header in shell.spec.ts.

const SETTINGS = 'http://127.0.0.1:3199/rest/v1/rpc/public_settings'
const DESKTOP = { width: 1440, height: 900 }
const LAPTOP = { width: 1366, height: 768 }
const TABLET = { width: 768, height: 1024 }
const PHONE = { width: 390, height: 844 }

const TILES = ['Audio', 'Lighting', 'Staging', 'Video', 'Effects', 'Rigging']
const SERVICES = ['Equipment Rentals', 'Art Installations', 'Event Production']
const CLOSING = 'Ready to Get Started?'

const token = (name: string): Rgb => rgb(CONTRACT.get(name)!)

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

const mainOf = (page: Page) => page.getByRole('main')
const titleOf = (page: Page) => mainOf(page).getByRole('heading', { level: 1 })
const heroOf = (page: Page) =>
  mainOf(page)
    .locator('section')
    .filter({ has: page.getByRole('heading', { level: 1, includeHidden: true }) })
const equipmentOf = (page: Page) => page.locator('#equipment')
const tileName = (page: Page, name: string) => equipmentOf(page).getByText(name, { exact: true })
const service = (page: Page, name: string) =>
  mainOf(page).getByRole('heading', { level: 3, name, exact: true })
const contactOf = (page: Page) => heroOf(page).getByRole('link', { name: 'Contact us', exact: true })
const exploreOf = (page: Page) => heroOf(page).getByRole('link', { name: 'Explore Equipment', exact: true })
/** The other link to the equipment, at the foot of the hero. */
const cueOf = (page: Page) => heroOf(page).locator('a[href$="#equipment"]').last()

/** A business fact as the site's settings give it. */
async function setting(page: Page, key: string): Promise<string> {
  const rows = (await (await page.request.post(SETTINGS)).json()) as { key: string; value: string }[]
  const row = rows.find((one) => one.key === key)
  if (!row) throw new Error(`the settings have no ${key}`)
  return row.value
}

async function boxOf(place: Locator): Promise<Box> {
  await expect(place).toBeVisible()
  return place.evaluate((element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect()
    return { left, top, right, bottom }
  })
}

/** The lines of the title as they are painted, without the copies behind it. */
const titleLines = (page: Page) =>
  titleOf(page).evaluate((title) => {
    const lines: { text: string; left: number; top: number; right: number; bottom: number }[] = []
    const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest('[aria-hidden="true"]')) continue
      const capitals = getComputedStyle(node.parentElement!).textTransform === 'uppercase'
      for (let i = 0; i < node.textContent!.length; i++) {
        const range = document.createRange()
        range.setStart(node, i)
        range.setEnd(node, i + 1)
        const { left, top, right, bottom, width } = range.getBoundingClientRect()
        if (width === 0) continue
        const letter = capitals ? node.textContent![i]!.toUpperCase() : node.textContent![i]!
        const line = lines.find((one) => Math.abs(one.top - top) < (bottom - top) / 2)
        if (line) {
          line.text += letter
          line.left = Math.min(line.left, left)
          line.right = Math.max(line.right, right)
        } else lines.push({ text: letter, left, top, right, bottom })
      }
    }
    return lines.map((line) => ({ ...line, text: line.text.trim() }))
  })

/** The texts of the hero in the order of the page, without the title, buttons and hidden copies. */
const heroTexts = (page: Page) =>
  heroOf(page).evaluate((hero) => {
    const found = new Map<
      Element,
      { text: string; link: boolean; left: number; top: number; right: number; bottom: number }
    >()
    const walker = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!
      if (!node.textContent!.trim() || parent.closest('[aria-hidden="true"], button, h1, script, noscript'))
        continue
      const range = document.createRange()
      range.selectNodeContents(parent)
      const { left, top, right, bottom } = range.getBoundingClientRect()
      const text = parent.textContent.replace(/\s+/g, ' ').trim()
      found.set(parent, { text, link: parent.closest('a') !== null, left, top, right, bottom })
    }
    return [...found.values()]
  })

/** The hero's parts by their place on the page: badge, title, tagline, facts, buttons, number tiles. */
async function heroParts(page: Page) {
  const texts = await heroTexts(page)
  const button = texts.findIndex(({ link }) => link)
  const plain = texts.slice(button).filter(({ link }) => !link)
  return { badge: texts[0], tagline: texts[1], facts: texts.slice(2, button), numbers: plain }
}

/** The painted surface that carries this text: its nearest ancestor with a fill or an edge. */
function surface(text: Locator) {
  return text.evaluateHandle((element) => {
    for (let one: Element | null = element; one && one.tagName !== 'SECTION'; one = one.parentElement) {
      const style = getComputedStyle(one)
      if (style.backgroundClip === 'text') continue
      const filled = style.backgroundImage !== 'none' || !/, 0\)$|transparent/.test(style.backgroundColor)
      if (filled || Number.parseFloat(style.borderTopWidth) > 0) return one as HTMLElement
    }
    throw new Error(`"${element.textContent}" stands on no card or tile`)
  })
}

/** How many of these stand side by side in the first row. */
const inFirstRow = (tops: number[]) => tops.filter((top) => Math.abs(top - tops[0]!) < 4).length
const topsOf = (places: Locator[]) => Promise.all(places.map(async (place) => (await boxOf(place)).top))

test.describe('the home page', () => {
  test('has the sections of the original in its order', async ({ page }) => {
    await visit(page, '/')
    await expect(titleOf(page)).toHaveCount(1)
    await expect(equipmentOf(page).getByRole('heading', { level: 2 })).toHaveCount(1)
    await expect(mainOf(page).getByRole('heading', { level: 2 })).toHaveCount(3)
    await expect(mainOf(page).getByRole('heading', { level: 2 }).last()).toHaveText(CLOSING)
    for (const name of TILES) await expect(tileName(page, name)).toBeVisible()
    for (const name of SERVICES) await expect(service(page, name)).toBeVisible()

    const places = [
      titleOf(page),
      equipmentOf(page).getByRole('heading', { level: 2 }),
      ...TILES.map((name) => tileName(page, name)),
      mainOf(page).getByRole('heading', { level: 2 }).nth(1),
      ...SERVICES.map((name) => service(page, name)),
      mainOf(page).getByRole('heading', { level: 2, name: CLOSING }),
    ]
    const order = await mainOf(page).evaluate(
      (_main, elements) =>
        elements
          .slice(1)
          .every(
            (element, i) => elements[i]!.compareDocumentPosition(element!) & Node.DOCUMENT_POSITION_FOLLOWING,
          ),
      await Promise.all(places.map((place) => place.elementHandle())),
    )
    expect(order).toBe(true)
  })

  test('opens with badge, title, tagline, four facts, two buttons, four number tiles and the cue', async ({
    page,
  }) => {
    await visit(page, '/', DESKTOP)
    const { badge, tagline, facts, numbers } = await heroParts(page)
    expect(badge?.text).toBe('Equipment Rentals')
    expect(tagline?.text).toBe(await setting(page, 'business.tagline'))
    expect(facts).toHaveLength(4)
    // Four labels, and in place of each number the owner has not given, a TODO.
    expect(numbers).toHaveLength(8)
    expect(numbers.filter(({ text }) => text.startsWith('TODO(owner)'))).toHaveLength(4)
    await expect(contactOf(page)).toHaveAttribute('href', '/contact')
    await expect(exploreOf(page)).toHaveAttribute('href', /^\/?#equipment$/)
    await expect(heroOf(page).locator('a[href$="#equipment"]')).toHaveCount(2)

    const title = await boxOf(titleOf(page))
    const [contact, explore, cue] = [
      await boxOf(contactOf(page)),
      await boxOf(exploreOf(page)),
      await boxOf(cueOf(page)),
    ]
    const down: [string, Box[]][] = [
      ['badge', [badge!]],
      ['title', [title]],
      ['tagline', [tagline!]],
      ['facts', facts],
      ['buttons', [contact, explore]],
      ['number tiles', numbers],
      ['cue', [cue]],
    ]
    for (const [i, [name, boxes]] of down.entries()) {
      if (i === 0) continue
      const above = Math.max(...down[i - 1]![1].map(({ bottom }) => bottom))
      const top = Math.min(...boxes.map((box) => box.top))
      expect(top, `the ${name} are below the ${down[i - 1]![0]}`).toBeGreaterThanOrEqual(above)
    }
  })

  for (const { size, numbers, tiles, services } of [
    { size: DESKTOP, numbers: 4, tiles: 6, services: 3 },
    { size: TABLET, numbers: 4, tiles: 3, services: 3 },
    // How many tiles share a row on a phone is left open: the original has one, which makes a long page.
    { size: PHONE, numbers: 2, tiles: null, services: 1 },
  ]) {
    test(`stands in the rows of the original at ${size.width} pixels`, async ({ page }) => {
      await visit(page, '/', size)
      const labels = (await heroParts(page)).numbers.filter(({ text }) => !text.startsWith('TODO'))
      expect(inFirstRow(labels.map(({ top }) => top)), 'number tiles').toBe(numbers)
      if (tiles) {
        expect(inFirstRow(await topsOf(TILES.map((name) => tileName(page, name)))), 'tiles').toBe(tiles)
      }
      expect(inFirstRow(await topsOf(SERVICES.map((name) => service(page, name)))), 'services').toBe(services)
    })
  }

  for (const size of [DESKTOP, LAPTOP]) {
    test(`fills one screen at ${size.width} by ${size.height}, with everything in it readable`, async ({
      page,
    }) => {
      await visit(page, '/', size)
      const { badge, tagline, facts, numbers } = await heroParts(page)
      expect(facts).toHaveLength(4)
      expect(numbers).toHaveLength(8)
      const hero = await boxOf(heroOf(page))
      expect(hero.bottom).toBeGreaterThanOrEqual(size.height - 1)
      const header = (await boxOf(page.getByRole('banner'))).bottom
      const parts = [
        badge!,
        ...(await titleLines(page)),
        tagline!,
        ...facts,
        await boxOf(contactOf(page)),
        await boxOf(exploreOf(page)),
        ...numbers,
        await boxOf(cueOf(page)),
      ]
      for (const [i, part] of parts.entries()) {
        expect(part.top, `part ${i} is below the header`).toBeGreaterThanOrEqual(header)
        expect(part.bottom, `part ${i} is on the first screen`).toBeLessThanOrEqual(size.height)
        expect(part.left).toBeGreaterThanOrEqual(0)
        expect(part.right).toBeLessThanOrEqual(size.width)
      }
    })
  }

  test('has no link that leads nowhere, and no button of a part that does not exist', async ({ page }) => {
    await visit(page, '/')
    const links = await mainOf(page)
      .locator('a')
      .evaluateAll((all) =>
        all.map((link) => ({
          text: (link.getAttribute('aria-label') ?? link.textContent).trim(),
          href: link.getAttribute('href') ?? '',
        })),
      )
    expect(links.length).toBeGreaterThanOrEqual(4)
    for (const { text, href } of links) {
      expect(text, `the link to ${href} has a name`).not.toBe('')
      const { pathname, hash } = new URL(href, 'http://site.example/')
      expect(href, `the link "${text}"`).not.toMatch(/^#?$|^javascript:/)
      if (pathname === '/') await expect(page.locator(`[id="${hash.slice(1)}"]`), text).toHaveCount(1)
      else expect((await page.request.get(pathname)).status(), `${text}: ${href}`).toBe(200)
    }
    // No tile or service has a page yet.
    await expect(equipmentOf(page).getByRole('link')).toHaveCount(0)
    await expect(service(page, SERVICES[0]!)).toBeVisible()
    for (const name of SERVICES) {
      await expect(mainOf(page).getByRole('link', { name })).toHaveCount(0)
    }
    await expect(
      mainOf(page).getByRole('button', { name: /demo|started|sign|account|quote|browse/i }),
    ).toHaveCount(0)
  })

  for (const [name, link] of [
    ['the button "Explore Equipment"', exploreOf],
    ['the scroll cue', cueOf],
  ] as const) {
    test(`${name} brings the equipment into view, below the header`, async ({ page }) => {
      await visit(page, '/', DESKTOP)
      const heading = equipmentOf(page).getByRole('heading', { level: 2 })
      await expect(heading).not.toBeInViewport()
      await expect(link(page)).toBeVisible()
      await link(page).click()
      await expect(heading).toBeInViewport({ ratio: 1 })
      await settled(page)
      const header = (await boxOf(page.getByRole('banner'))).bottom
      expect((await boxOf(heading)).top).toBeGreaterThanOrEqual(header)
    })
  }

  test('has none of the old claims', async ({ page }) => {
    await visit(page, '/')
    // It must be the finished page: an empty one has no claims either.
    await expect(mainOf(page).getByRole('heading', { level: 2, name: CLOSING })).toBeVisible()
    expect(claimsIn(await page.locator('body').innerText())).toEqual([])
    // Not for search engines either.
    const hidden = await page.locator('head, script[type="application/ld+json"]').allTextContents()
    expect(claimsIn(hidden.join(' '))).toEqual([])
  })

  test('has no stage: no beams, no blended light and nothing upside down', async ({ page }) => {
    await visit(page, '/')
    const left = await mainOf(page).evaluate((main) =>
      [main, ...main.querySelectorAll('*')].flatMap((element) =>
        ['', '::before', '::after'].flatMap((part) => {
          const style = getComputedStyle(element, part || undefined)
          if (part && style.content === 'none') return []
          const found = []
          if (/conic-gradient/.test(style.backgroundImage)) found.push('a beam')
          if (style.mixBlendMode !== 'normal') found.push('blended light')
          if (new DOMMatrix(style.transform === 'none' ? '' : style.transform).d < 0)
            found.push('a reflection')
          return found.map((what) => `${what} on <${element.tagName.toLowerCase()}>${part}`)
        }),
      ),
    )
    expect(left).toEqual([])
  })
})

test.describe('the home title', () => {
  for (const { size, smallest } of [
    { size: DESKTOP, smallest: 96 },
    { size: LAPTOP, smallest: 96 },
    { size: PHONE, smallest: 44 },
  ]) {
    test(`is the name in capitals on two lines, at least ${smallest} pixels high at ${size.width}`, async ({
      page,
    }) => {
      await visit(page, '/', size)
      const name = (await setting(page, 'business.name')).toUpperCase()
      const at = name.indexOf('&')
      expect(at, 'the name has an "&" to break before').toBeGreaterThan(0)
      expect((await titleLines(page)).map(({ text }) => text)).toEqual([
        name.slice(0, at).trim(),
        name.slice(at).trim(),
      ])
      const type = await titleOf(page).evaluate((title) => {
        const { fontSize, fontWeight } = getComputedStyle(title)
        return { size: Number.parseFloat(fontSize), weight: Number(fontWeight) }
      })
      expect(type.size).toBeGreaterThanOrEqual(smallest)
      expect(type.weight).toBe(900)
    })
  }

  test('has copies behind it that are neither read out nor selected', async ({ page }) => {
    await visit(page, '/')
    const first = (await setting(page, 'business.name')).split('&')[0]!.trim()
    const copies = heroOf(page).locator('[aria-hidden="true"]').filter({ hasText: first })
    expect(await copies.count(), 'the halo is a copy of the title').toBeGreaterThan(0)
    const select = await copies.evaluateAll((all) =>
      all.map((copy) => {
        const style = getComputedStyle(copy)
        return style.userSelect || style.getPropertyValue('-webkit-user-select')
      }),
    )
    expect(select.filter((value) => value !== 'none')).toEqual([])
  })
})

test.describe('the colours of the home page, as painted', () => {
  test.skip(
    ({ isMobile, browserName }) => isMobile || browserName !== 'chromium',
    'measured at both widths in one engine, at one dot to a pixel',
  )

  const NOTHING_BUT = (shown: string) => `
    html, body { background: #000 !important }
    body *, body *::before, body *::after { visibility: hidden !important }
    ${shown}, ${shown} * {
      visibility: visible !important; background: none !important; text-shadow: none !important; filter: none !important;
      -webkit-text-fill-color: #fff !important
    }
    ${shown} [aria-hidden="true"], ${shown} [aria-hidden="true"] * { visibility: hidden !important }`

  const picture = (page: Page, { left, top, right, bottom }: Box) =>
    page.screenshot({ scale: 'css', clip: { x: left, y: top, width: right - left, height: bottom - top } })

  /** A picture under other styles, which are taken away again. */
  async function pictureWith(page: Page, content: string, clip: Box) {
    const style = await page.addStyleTag({ content })
    const taken = await picture(page, clip)
    await style.evaluate((element: HTMLStyleElement) => element.remove())
    return taken
  }

  /** Whole pixels around a box, so that two pictures of it fit on each other. */
  const around = ({ left, top, right, bottom }: Box, aside = 0): Box => ({
    left: Math.floor(left) - aside,
    top: Math.floor(top),
    right: Math.ceil(right) + aside,
    bottom: Math.ceil(bottom),
  })

  /** Holds the halo at its strongest, and puts the sparkle away: a dot may drift by. */
  async function strongestHalo(page: Page) {
    await page.addStyleTag({ content: 'canvas, .still-sparkles { display: none !important }' })
    await page.evaluate(() => {
      document.documentElement.dataset.effects = 'playing'
    })
    const held = await heroOf(page).evaluate((hero) => {
      let count = 0
      for (const one of hero.getAnimations({ subtree: true })) {
        const effect = one.effect as KeyframeEffect
        const strengths = effect.getKeyframes().flatMap(({ opacity }) => (opacity ? [Number(opacity)] : []))
        const target = effect.target as HTMLElement | null
        if (effect.getTiming().iterations !== Infinity || !target || strengths.length === 0) continue
        target.style.setProperty('animation', 'none', 'important')
        target.style.setProperty('opacity', String(Math.max(...strengths)), 'important')
        count++
      }
      return count
    })
    expect(held, 'the title has a halo that breathes').toBeGreaterThan(0)
  }

  /** The letters of one line, measured against what is painted around them. */
  async function letteringOf(page: Page, selector: string, line: Box) {
    // Wide enough for the pixels beside the letters; above and below, the line has room for them.
    const clip = around(line, 6)
    const letters = await pictureWith(page, NOTHING_BUT(selector), clip)
    return lettering(page, await picture(page, clip), letters)
  }

  for (const size of [DESKTOP, PHONE]) {
    test(`the first line of the title runs from green to cyan and the second is white at ${size.width}`, async ({
      page,
    }) => {
      await visit(page, '/', size)
      const [first, second] = await titleLines(page)
      expect(second, 'the title has a second line').toBeDefined()
      const gradient = await letteringOf(page, 'h1', first!)
      expect(Math.abs(hue(gradient.first)! - hue(token('neon-green'))!), `${gradient.first}`).toBeLessThan(12)
      expect(Math.abs(hue(gradient.last)! - hue(token('neon-cyan'))!), `${gradient.last}`).toBeLessThan(12)
      const white = await letteringOf(page, 'h1', second!)
      for (const colour of [white.first, white.last]) expect(colour).toEqual(token('foreground'))
    })

    test(`the letters of the first line keep 3:1 beside the strongest halo at ${size.width}`, async ({
      page,
    }) => {
      await visit(page, '/', size)
      await strongestHalo(page)
      const [first] = await titleLines(page)
      const { faintest } = await letteringOf(page, 'h1', first!)
      expect(faintest.contrast, JSON.stringify(faintest)).toBeGreaterThanOrEqual(3)
      // The check itself: a strong halo right behind the letters is found.
      await page.addStyleTag({
        content: 'h1 { filter: drop-shadow(0 0 20px #00ff88) drop-shadow(0 0 20px #00ff88) !important }',
      })
      const planted = (await letteringOf(page, 'h1', first!)).faintest
      expect(planted.contrast, `with a planted halo: ${JSON.stringify(planted)}`).toBeLessThan(3)
    })

    test(`nothing behind badge, tagline and facts is brighter than glow at ${size.width}`, async ({
      page,
    }) => {
      await visit(page, '/', size)
      const { badge, tagline, facts } = await heroParts(page)
      expect(facts).toHaveLength(4)
      await strongestHalo(page)
      // Only these letters go. What they stand on stays, and so does the title with its halo.
      await heroOf(page).evaluate((hero) => {
        const walker = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT)
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const parent = node.parentElement!
          if (!node.textContent!.trim() || parent.closest('h1, [aria-hidden="true"]')) continue
          parent.style.setProperty('-webkit-text-fill-color', 'transparent', 'important')
        }
      })
      for (const text of [badge!, tagline!, ...facts]) {
        const found = await brightest(page, await picture(page, around(text)))
        expect(luminance(found), `behind "${text.text}": ${found}`).toBeLessThanOrEqual(
          luminance(token('glow')),
        )
      }
    })

    test(`the hero has the haze a second time, and quiet text stays readable on it, at ${size.width}`, async ({
      page,
    }) => {
      await visit(page, '/', size)
      await page.addStyleTag({
        content: `canvas, .still-sparkles { display: none !important }
          header, footer { visibility: hidden !important }`,
      })
      const hero = await boxOf(heroOf(page))
      // Everything with words or a drawing goes; a layer of light has neither.
      await heroOf(page).evaluate((section) => {
        for (const part of section.querySelectorAll<HTMLElement>('*')) {
          if (part.textContent.trim() || part.matches('svg, svg *, img, a, button'))
            part.style.setProperty('visibility', 'hidden', 'important')
        }
      })
      // The whole hero, also where it is higher than the screen of a phone.
      await page.setViewportSize({ width: size.width, height: Math.max(size.height, Math.ceil(hero.bottom)) })
      const whole = around(await boxOf(heroOf(page)))
      const [width, height] = [whole.right - whole.left, whole.bottom - whole.top]
      const twice = await picture(page, whole)
      const once = await pictureWith(page, 'main section { visibility: hidden !important }', whole)
      const centres = [
        { name: 'neon-purple', x: 0.2, y: 0.5 },
        { name: 'neon-green', x: 0.8, y: 0.2 },
        { name: 'neon-cyan', x: 0.4, y: 0.8 },
      ]
      const places = centres.map(({ x, y }): [number, number] => [x * width, y * height])
      const [under, over] = [await coloursAt(page, once, places), await coloursAt(page, twice, places)]
      for (const [i, { name }] of centres.entries()) {
        // The strongest channel of the glow: a tenth more of it, or a little less under the others.
        const colour = token(name)
        const channel = colour.indexOf(Math.max(...colour))
        const added = over[i]![channel]! - under[i]![channel]!
        expect(added, `${name}: from ${under[i]} to ${over[i]}`).toBeGreaterThanOrEqual(
          colour[channel]! * 0.06,
        )
      }
      const peak = await brightest(page, twice)
      expect(contrast(token('muted-foreground'), peak), `quiet text on ${peak}`).toBeGreaterThanOrEqual(4.5)
      for (const end of ['neon-green', 'neon-cyan', 'neon-purple', 'neon-orange', 'neon-yellow']) {
        expect(contrast(token(end), peak), `${end} on ${peak}`).toBeGreaterThanOrEqual(3)
      }
    })
  }

  /** The words of the hero that a still dot lies on, or within 2 pixels of. */
  async function wordsWithDots(page: Page) {
    const words = await heroOf(page).evaluate((hero) => {
      const found: { text: string; left: number; top: number; right: number; bottom: number }[] = []
      const walker = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent!.trim() || node.parentElement!.closest('[aria-hidden="true"], .sr-only'))
          continue
        const range = document.createRange()
        range.selectNodeContents(node)
        for (const { left, top, right, bottom } of range.getClientRects())
          found.push({ text: node.textContent!.trim(), left, top, right, bottom })
      }
      return found
    })
    const { right, bottom } = await boxOf(heroOf(page))
    const clip = { x: 0, y: 0, width: Math.ceil(right), height: Math.ceil(bottom) }
    // The hero can be higher than the screen, hence fullPage. The letters go, or they would hide a dot.
    const shot = async (dots: string) => {
      const style = await page.addStyleTag({
        content: `header { visibility: hidden !important }
          main * { -webkit-text-fill-color: transparent !important; text-shadow: none !important; filter: none !important }
          main svg { visibility: hidden !important }
          main h1 *, main [aria-hidden="true"] > span { background-image: none !important }
          .still-sparkles { visibility: ${dots} !important }`,
      })
      const taken = await page.screenshot({ scale: 'css', fullPage: true, clip })
      await style.evaluate((element: HTMLStyleElement) => element.remove())
      return taken.toString('base64')
    }
    return page.evaluate(
      async ({ on, off, words }) => {
        const read = async (data: string) => {
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
          const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')
          if (!canvas) throw new Error('no canvas')
          canvas.drawImage(image, 0, 0)
          return canvas.getImageData(0, 0, image.width, image.height)
        }
        const [dotted, bare] = [await read(on), await read(off)]
        const { width } = dotted
        const isDot = (x: number, y: number) =>
          Math.abs(dotted.data[(y * width + x) * 4 + 1]! - bare.data[(y * width + x) * 4 + 1]!) > 8
        let seen = 0
        for (let i = 0; i < width * dotted.height; i++) if (isDot(i % width, Math.floor(i / width))) seen++
        const hit = words.filter(({ left, top, right, bottom }) => {
          for (let y = Math.floor(top) - 2; y < Math.ceil(bottom) + 2; y++)
            for (let x = Math.max(0, Math.floor(left) - 2); x < Math.min(width, Math.ceil(right) + 2); x++)
              if (isDot(x, y)) return true
          return false
        })
        return { seen, hit: hit.map(({ text }) => text) }
      },
      { on: await shot('visible'), off: await shot('hidden'), words },
    )
  }

  for (const spaced of [false, true]) {
    test(`the still dots stay off the words${spaced ? ' with wider text spacing' : ''}`, async ({ page }) => {
      test.setTimeout(90_000)
      await visit(page, '/')
      if (spaced) {
        // The amounts of WCAG 1.4.12.
        await page.addStyleTag({
          content: `* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important }
            p { margin-bottom: 2em !important }`,
        })
      }
      for (const size of [
        { width: 320, height: 640 },
        { width: 360, height: 740 },
        { width: 375, height: 667 },
        PHONE,
        { width: 412, height: 839 },
        TABLET,
        { width: 1024, height: 768 },
        LAPTOP,
        DESKTOP,
        { width: 1920, height: 1080 },
      ]) {
        await page.setViewportSize(size)
        await settled(page)
        const { seen, hit } = await wordsWithDots(page)
        const at = `${size.width} by ${size.height}`
        expect(seen, `there are dots at ${at}`).toBeGreaterThan(0)
        expect.soft(hit, at).toEqual([])
      }
      // The check itself: without the mask, dots do lie on words.
      await page.addStyleTag({ content: '.still-sparkles { mask-image: none !important }' })
      await page.setViewportSize({ width: 320, height: 640 })
      expect((await wordsWithDots(page)).hit).not.toEqual([])
    })
  }

  test('each tile has the gradient of its equipment type, with black text', async ({ page }) => {
    await visit(page, '/', DESKTOP)
    await expect(tileName(page, 'Audio')).toBeVisible()
    await tileName(page, 'Audio').scrollIntoViewIfNeeded()
    await settled(page)
    for (const [name, from, to] of [
      ['Audio', 'neon-purple', 'neon-cyan'],
      ['Lighting', 'neon-orange', 'neon-yellow'],
      ['Staging', 'neon-green', 'neon-cyan'],
      ['Video', 'neon-purple', 'neon-cyan'],
      ['Effects', 'neon-green', 'neon-cyan'],
      ['Rigging', 'neon-orange', 'neon-yellow'],
    ] as const) {
      const text = tileName(page, name)
      await expect(text).toHaveCSS('color', 'rgb(0, 0, 0)')
      const box = await (
        await surface(text)
      ).evaluate((tile) => {
        const { left, top, right, bottom } = tile.getBoundingClientRect()
        return { left, top, right, bottom }
      })
      const corners = await coloursAt(page, await page.screenshot({ scale: 'css' }), [
        [box.left + 6, box.top + 6],
        [box.right - 6, box.bottom - 6],
      ])
      for (const [i, end] of [from, to].entries()) {
        expect(
          Math.abs(hue(corners[i]!)! - hue(token(end))!),
          `${name}: ${corners[i]} is ${end}`,
        ).toBeLessThan(15)
      }
    }
  })

  test('the headings change colour: green over the equipment, purple over the services', async ({ page }) => {
    await visit(page, '/', DESKTOP)
    const headings = mainOf(page).getByRole('heading', { level: 2 })
    await expect(headings).toHaveCount(3)
    for (const [i, from] of ['neon-green', 'neon-purple'].entries()) {
      const heading = headings.nth(i)
      await heading.evaluate((element) => {
        element.id ||= 'measured'
      })
      const id = await heading.getAttribute('id')
      await heading.scrollIntoViewIfNeeded()
      await settled(page)
      const { first } = await letteringOf(page, `[id="${id}"]`, await boxOf(heading))
      expect(Math.abs(hue(first)! - hue(token(from))!), `${first} is ${from}`).toBeLessThan(15)
    }
  })

  test('the check itself: light up to 2 pixels outside a letter is found, and no further', async ({
    page,
  }) => {
    const light = async (from: number) => {
      await plant(
        page,
        'block',
        `<div id="letter" style="position:absolute;left:40px;top:40px;width:40px;height:40px;background:#fff;
          box-shadow:0 0 0 ${from - 1}px #000, 0 0 0 6px #00ff88"></div><p>Sample</p>`,
      )
      const clip = { left: 20, top: 20, right: 100, bottom: 100 }
      const letters = await pictureWith(page, '#letter { box-shadow: none !important }', clip)
      return brightest(page, await picture(page, clip), letters)
    }
    expect(await light(1)).toEqual(token('neon-green'))
    expect(await light(2)).toEqual(token('neon-green'))
    expect(await light(3)).toEqual([0, 0, 0])
  })
})

test.describe('the headings and cards of the home page', () => {
  for (const { size, height } of [
    { size: DESKTOP, height: 48 },
    { size: PHONE, height: 29 },
  ]) {
    test(`section titles are ${height} pixels high at ${size.width}`, async ({ page }) => {
      await visit(page, '/', size)
      const sizes = await mainOf(page)
        .getByRole('heading', { level: 2 })
        .evaluateAll((all) => all.map((one) => Math.round(Number.parseFloat(getComputedStyle(one).fontSize))))
      expect(sizes).toEqual([height, height, height])
    })
  }

  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    const still = reducedMotion === 'reduce'
    test(`tiles and service cards ${still ? 'do not grow under reduced motion' : 'grow by 5%'} when pointed at`, async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, 'a phone has no hover')
      await page.emulateMedia({ reducedMotion })
      await visit(page, '/', DESKTOP)
      for (const text of [tileName(page, 'Audio'), service(page, 'Event Production')]) {
        await expect(text).toBeVisible()
        const card = await surface(text)
        const grown = () =>
          card.evaluate((element) => element.getBoundingClientRect().width / element.offsetWidth)
        await text.scrollIntoViewIfNeeded()
        await page.mouse.move(0, 0)
        await settled(page)
        expect(await grown()).toBeCloseTo(1, 2)
        await text.hover()
        await settled(page)
        expect(await grown()).toBeCloseTo(still ? 1 : 1.05, 2)
      }
    })
  }
})

test.describe("what is left of the framework's starter", () => {
  test('each page has its own title', async ({ page }) => {
    const name = await setting(page, 'business.name')
    await page.goto('/')
    await expect(page).toHaveTitle(name)
    await page.goto('/contact')
    await expect(page).toHaveTitle(`Contact | ${name}`)
  })

  test('the icons are images of our own', async ({ page }) => {
    await page.goto('/')
    for (const rel of ['icon', 'apple-touch-icon']) {
      const icon = page.locator(`link[rel="${rel}"]`)
      await expect(icon).toHaveCount(1)
      const href = (await icon.getAttribute('href')) ?? ''
      expect(href).toMatch(/^\/(apple-)?icon\.png/)
      const response = await page.request.get(href)
      expect(response.status()).toBe(200)
      expect(response.headers()['content-type']).toContain('image/png')
    }
  })

  for (const file of ['favicon.ico', 'file.svg', 'globe.svg', 'next.svg', 'vercel.svg', 'window.svg']) {
    test(`the starter's ${file} is gone`, async ({ request }) => {
      expect((await request.get(`/${file}`)).status()).toBe(404)
    })
  }
})
