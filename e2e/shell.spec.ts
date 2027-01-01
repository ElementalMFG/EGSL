import { expect, test, type Locator, type Page } from '@playwright/test'
import { sampleNav, siteNav, type NavEntry } from '../lib/navigation/site-nav'
import type { Tone } from '../lib/design/tones'
import { gradientShares, paintedShares, type Shares } from './support/gradients'
import {
  expectFilledHeader,
  expectNamed,
  expectWideMenu,
  FILLED,
  FILLED_WIDTHS,
  FOLD,
  SAMPLES,
} from './support/header'
import { expectNoSidewaysScroll, expectOneRow } from './support/layout'
import { coloursAt } from './support/pixels'
import { settled, visit } from './support/visit'

// The public frame and the contact page: User Story 1 (T014, T045). The home page itself is in home.spec.ts.
// /design/frame is the frame with the sample menu, and /design/frame/filled also has a sample basket and
// account. The stand-in settings hold no phone number or email; settings-change.spec.ts covers the header
// row with a real number in it.

const WIDE = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }
const SIDEWAYS = { width: 844, height: 390 }
const PHONE_WIDTHS = [390, 360, 320]

const FRAMES: { path: string; nav: readonly NavEntry[] }[] = [
  { path: '/', nav: siteNav },
  { path: '/contact', nav: siteNav },
  { path: '/design/frame', nav: sampleNav },
  { path: FILLED, nav: sampleNav },
]

/** The sections with a drop-down, and the gradient of each (data-model.md NavEntry.tone). */
const TONES: readonly [label: string, tone: Tone][] = [
  ['Audio Equipment', 'audio'],
  ['Lighting Systems', 'lighting'],
  ['Stage & DJ', 'neon'],
  ['Services', 'neon'],
  ['About', 'neon'],
]

/** The entries of a section's drop-down. Its own page, the first one, is the panel. */
function childrenOf(label: string) {
  const [panel, ...entries] = sampleNav.find((entry) => entry.label === label)?.children ?? []
  if (!panel) throw new Error(`the sample menu has no section "${label}" with sub-pages`)
  return { panel, entries }
}
const { panel: servicesPanel, entries: servicesEntries } = childrenOf('Services')
const subEntries = [servicesPanel, ...servicesEntries]

/** Every page a menu names, sub-pages included. */
const linksOf = (nav: readonly NavEntry[]) =>
  nav.flatMap((entry): readonly Pick<NavEntry, 'label' | 'href'>[] => entry.children ?? [entry])

const headerOf = (page: Page) => page.getByRole('banner')
const footerOf = (page: Page) => page.getByRole('contentinfo')
const logoOf = (page: Page) => headerOf(page).getByRole('link', { name: /home$/ })
/** The "EG" of the logo. */
const tileOf = (page: Page) => logoOf(page).getByText('EG', { exact: true })
const contactOf = (page: Page) => headerOf(page).getByRole('link', { name: 'Contact us' })
const phoneOf = (page: Page) =>
  headerOf(page).getByText('TODO(owner): phone number').filter({ visible: true })
const mainNav = (page: Page) => headerOf(page).getByRole('navigation', { name: 'Main' })
const menuButton = (page: Page) => headerOf(page).getByRole('button', { name: 'Menu' })
const menuOf = (page: Page) => page.getByRole('dialog', { name: 'Menu' })
const sectionButton = (page: Page, name: string) => mainNav(page).getByRole('button', { name })
const servicesButton = (page: Page) => sectionButton(page, 'Services')
/** A drop-down entry's name includes its description, which no other link has. */
const dropDownEntry = (page: Page, { description }: { description: string }) =>
  page.getByRole('link', { name: description })

async function open(page: Page, path: string, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await page.goto(path)
}

async function openMenu(page: Page) {
  await menuButton(page).click()
  await expect(menuOf(page)).toBeVisible()
}

/** Every entry of the menu is in the open phone menu; sections with sub-pages may need opening. */
async function expectAllSections(menu: Locator, nav: readonly NavEntry[]) {
  for (const entry of nav) {
    if (!entry.children) {
      await expect(menu.getByRole('link', { name: entry.label, exact: true })).toHaveAttribute(
        'href',
        entry.href,
      )
      continue
    }
    const section = menu.getByRole('button', { name: entry.label })
    if ((await section.count()) > 0) await section.click()
    for (const child of entry.children) {
      const link = menu.locator(`a[href="${child.href}"]`)
      await link.scrollIntoViewIfNeeded()
      await expect(link).toBeVisible()
      await expect(link).toContainText(child.label)
    }
  }
}

/** Makes the page long enough to scroll, whatever is on it. `addStyleTag` hangs without JavaScript. */
const makeLong = (page: Page) =>
  page.evaluate(() => {
    const style = document.createElement('style')
    style.textContent = 'main { min-height: 3000px !important } body { padding-bottom: 2000px }'
    document.head.append(style)
  })

const scrolled = (page: Page) => page.evaluate(() => window.scrollY)

/** Tries to scroll the way a visitor does. Phones have no wheel, so there it is the keyboard. */
async function tryToScroll(page: Page, isMobile: boolean) {
  if (isMobile) {
    await page.keyboard.press('PageDown')
  } else {
    await page.mouse.move(200, 400)
    await page.mouse.wheel(0, 600)
  }
}

const expectScrolls = (page: Page, isMobile: boolean) =>
  expect(async () => {
    await tryToScroll(page, isMobile)
    await expect.poll(() => scrolled(page), { timeout: 1_000 }).toBeGreaterThan(0)
  }).toPass({ timeout: 10_000 })

/** How see-through an element's own background is: 0 is clear, 1 is solid. */
const solidity = (element: Locator) =>
  element.evaluate((node) => {
    const canvas = document.createElement('canvas').getContext('2d')
    if (!canvas) throw new Error('no canvas')
    canvas.fillStyle = getComputedStyle(node).backgroundColor
    canvas.fillRect(0, 0, 1, 1)
    return (canvas.getImageData(0, 0, 1, 1).data[3] ?? 0) / 255
  })

/** What marks a link apart from its words. */
const look = (element: Locator) =>
  element.evaluate((node) =>
    [undefined, '::before', '::after'].map((part) => {
      const style = getComputedStyle(node, part)
      return [
        style.color,
        style.backgroundColor,
        style.textDecorationLine,
        style.fontWeight,
        style.borderBottomWidth,
        style.borderBottomColor,
        style.boxShadow,
        style.opacity,
        style.content,
      ].join(' ')
    }),
  )

/** This tone is painted on at least `least` of the part, and no other tone is. */
function expectTone(shares: Shares, tone: Tone, least: number, what: string) {
  expect(shares[tone], `${what} in ${tone}: ${JSON.stringify(shares)}`).toBeGreaterThanOrEqual(least)
  for (const [other, share] of Object.entries(shares)) {
    if (other !== tone) expect(share, `${what} also in ${other}`).toBeLessThan(least / 5)
  }
}

/** The colour the letters are painted in. */
const inkOf = (element: Locator) => element.evaluate((node) => getComputedStyle(node).webkitTextFillColor)
const BLACK = 'rgb(0, 0, 0)'

/** As following a link to a page that does not exist yet: Next.js follows the address bar. */
const goAsIf = (page: Page, href: string) =>
  page.evaluate((address) => window.history.pushState(null, '', address), href)

/** How many pixels of a picture are the pink a test has put behind something. */
const pinkIn = (page: Page, picture: Buffer) =>
  page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
    const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')
    if (!canvas) throw new Error('no canvas')
    canvas.drawImage(image, 0, 0)
    const pixels = canvas.getImageData(0, 0, image.width, image.height).data
    let pink = 0
    for (let i = 0; i < pixels.length; i += 4) {
      if (Math.min(pixels[i]!, pixels[i + 2]!) - pixels[i + 1]! > 60) pink++
    }
    return pink
  }, picture.toString('base64'))

/** A visible point of the main content with nothing to press on it. */
async function emptySpot(page: Page) {
  const spot = await page.evaluate(() => {
    for (let y = window.innerHeight - 10; y > 0; y -= 20) {
      for (let x = 10; x < window.innerWidth; x += 50) {
        const element = document.elementFromPoint(x, y)
        if (element?.closest('main') && !element.closest('a, button, input, select, textarea, label')) {
          return { x, y }
        }
      }
    }
    return null
  })
  if (!spot) throw new Error('the main content has no empty spot')
  return spot
}

// A test that presses the wrong thing must not reach the real Facebook or Instagram.
test.beforeEach(({ page }) =>
  page.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  ),
)

test.describe('scenario 1: the header on a wide screen', () => {
  for (const { path, nav } of FRAMES) {
    test(`${path} shows the tile and name, every section, the phone number and the contact button`, async ({
      page,
    }) => {
      await open(page, path, WIDE)
      await expect(logoOf(page)).toHaveAttribute('href', '/')
      await expect(tileOf(page)).toBeVisible()
      await expectNamed(logoOf(page))
      for (const section of await expectWideMenu(page, nav)) await expect(section).toBeVisible()

      await expect(phoneOf(page)).toBeVisible()
      await expect(contactOf(page)).toBeVisible()
      await expect(contactOf(page)).toHaveAttribute('href', '/contact')
      await expect(menuButton(page)).toBeHidden()
    })
  }

  for (const { width } of [WIDE, PHONE]) {
    test(`the name of the logo link holds the text it shows, and the name once, at ${width} pixels`, async ({
      page,
    }) => {
      await open(page, '/', { width, height: 844 })
      // Voice control finds a link by what it shows: on a phone that is only "EG" (WCAG 2.5.3).
      await expect(logoOf(page)).toHaveAccessibleName('EG E.G. Sound & Lighting home')
    })
  }

  test('the logo leads home and the contact button to the contact page', async ({ page }) => {
    await open(page, '/', WIDE)
    await contactOf(page).click()
    await expect(page).toHaveURL('/contact')
    await expect(page.getByRole('heading', { level: 1, name: 'Contact us' })).toBeVisible()
    await logoOf(page).click()
    await expect(page).toHaveURL('/')
  })

  for (const width of [1920, FOLD, FOLD - 1, 768, 390, 320]) {
    test(`the contact page is one press away at ${width} pixels`, async ({ page }) => {
      await open(page, FILLED, { width, height: 844 })
      await contactOf(page).click()
      await expect(page).toHaveURL('/contact')
    })
  }
})

test.describe("the original's look", () => {
  for (const { width, height } of [WIDE, PHONE]) {
    test(`the "EG" tile is black on the neon gradient at ${width} pixels`, async ({ page }) => {
      await visit(page, '/design/frame', { width, height })
      await expect(tileOf(page)).toBeVisible()
      expect(await inkOf(tileOf(page))).toBe(BLACK)
      expectTone(await paintedShares(page, tileOf(page)), 'neon', 0.15, 'the tile')
    })

    test(`the contact button is black on the neon gradient at ${width} pixels`, async ({ page }) => {
      await visit(page, '/design/frame', { width, height })
      expect(await inkOf(contactOf(page))).toBe(BLACK)
      expectTone(await paintedShares(page, contactOf(page)), 'neon', 0.2, 'the contact button')
    })
  }

  /** How far an element is turned, in degrees, and how much it has grown, with everything around it. */
  const pose = (element: Locator) =>
    element.evaluate((node) => {
      let matrix = new DOMMatrix()
      for (let part: Element | null = node; part; part = part.parentElement) {
        const { transform, rotate, scale } = getComputedStyle(part)
        const own = [
          rotate !== 'none' && `rotate(${rotate})`,
          scale !== 'none' && `scale(${scale.replace(/ /g, ',')})`,
        ]
        const steps = [...own, transform !== 'none' && transform].filter(Boolean).join(' ')
        matrix = new DOMMatrix(steps || 'none').multiply(matrix)
      }
      return {
        turn: Math.round(Math.abs((Math.atan2(matrix.b, matrix.a) * 180) / Math.PI) * 10) / 10,
        size: Math.round(Math.hypot(matrix.a, matrix.b) * 100) / 100,
      }
    })

  test('the tile turns and grows slightly when it is pointed at', async ({ page, hasTouch }) => {
    test.skip(hasTouch, 'a phone has no hover')
    await visit(page, '/design/frame', WIDE)
    expect(await pose(tileOf(page))).toEqual({ turn: 0, size: 1 })
    await tileOf(page).hover()
    await expect.poll(async () => (await pose(tileOf(page))).turn).toBeGreaterThan(2)
    await settled(page)
    const { turn, size } = await pose(tileOf(page))
    expect(turn).toBeLessThanOrEqual(10)
    expect(size).toBeGreaterThan(1.02)
    expect(size).toBeLessThanOrEqual(1.2)
  })

  test('the tile stands still under reduced motion', async ({ page, hasTouch }) => {
    test.skip(hasTouch, 'a phone has no hover')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await visit(page, '/design/frame', WIDE)
    await tileOf(page).hover()
    // Longer than the turn takes.
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(100)
      expect(await pose(tileOf(page))).toEqual({ turn: 0, size: 1 })
    }
  })

  test('the icons of the browser tab and the home screen show the neon tile', async ({ page }) => {
    await visit(page, '/')
    for (const rel of ['icon', 'apple-touch-icon']) {
      const href = await page.locator(`link[rel="${rel}"]`).first().getAttribute('href')
      const icon = await page.request.get(href ?? '')
      expect(icon.status(), rel).toBe(200)
      expectTone(await gradientShares(page, await icon.body()), 'neon', 0.15, rel)
    }
  })
})

test.describe('scenario 9: with a sample basket, "Sign In" and "Get Started"', () => {
  for (const width of FILLED_WIDTHS) {
    test(`the header is whole and on one row at ${width} pixels`, async ({ page }) => {
      await visit(page, FILLED, { width, height: 844 })
      await expectFilledHeader(page, width, phoneOf(page))
    })
  }

  test('the samples are buttons, not links to pages that do not exist', async ({ page }) => {
    await open(page, FILLED, WIDE)
    for (const name of SAMPLES) {
      await expect(headerOf(page).getByRole('button', { name })).toBeVisible()
      await expect(headerOf(page).getByRole('link', { name })).toHaveCount(0)
    }
  })

  // 011 brings a basket drawer: what a button in the menu opens must not go away together with the menu.
  for (const { width, where } of [
    { width: 390, where: 'the header' },
    { width: 360, where: 'the phone menu' },
  ]) {
    test(`what the basket opens from ${where} stays open, works by keyboard and gives the focus back`, async ({
      page,
    }) => {
      await visit(page, FILLED, { width, height: 844 })
      const inMenu = where === 'the phone menu'
      if (inMenu) await openMenu(page)
      const basket = (inMenu ? menuOf(page) : headerOf(page)).getByRole('button', { name: /basket/i })
      const drawer = page.getByRole('dialog', { name: /basket/i })

      await basket.focus()
      await page.keyboard.press('Enter')
      await expect(drawer).toBeVisible()
      // Longer than a menu takes to close, with everything in it.
      await page.waitForTimeout(700)
      await expect(drawer).toBeVisible()

      const inside = () => drawer.evaluate((element) => element.contains(document.activeElement))
      for (const key of ['Tab', 'Tab', 'Shift+Tab']) {
        await page.keyboard.press(key)
        await expect.poll(inside, key).toBe(true)
      }
      await page.keyboard.press('Escape')
      await expect(drawer).toBeHidden()
      await expect(basket).toBeFocused()
      if (!inMenu) return
      await expect(menuOf(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(menuOf(page)).toBeHidden()
      await expect(menuButton(page)).toBeFocused()
    })
  }

  test('every drop-down opens inside the window at the narrowest wide menu', async ({ page }) => {
    await visit(page, FILLED, { width: FOLD, height: 844 })
    for (const [label] of TONES) {
      await sectionButton(page, label).click()
      const { panel, entries } = childrenOf(label)
      for (const entry of [panel, ...entries]) await expect(dropDownEntry(page, entry)).toBeVisible()
      await settled(page)
      for (const entry of [panel, ...entries]) {
        await expect(dropDownEntry(page, entry)).toBeInViewport({ ratio: 1 })
      }
      await expectNoSidewaysScroll(page)
    }
  })
})

test.describe('scenario 2: the header while scrolling', () => {
  for (const size of [WIDE, PHONE]) {
    test(`stays on screen and covers nothing jumped to, at ${size.width} pixels`, async ({ page }) => {
      await open(page, '/design/frame', size)
      await makeLong(page)
      // As following a link to a place on the page does; the footer has room below it to scroll.
      await footerOf(page).evaluate((element) => element.scrollIntoView({ behavior: 'instant' }))
      await expect.poll(() => scrolled(page)).toBeGreaterThan(1_000)

      const header = await headerOf(page).boundingBox()
      const footer = await footerOf(page).boundingBox()
      if (!header || !footer) throw new Error('the header or footer is not shown')
      expect(Math.abs(header.y)).toBeLessThanOrEqual(1)
      expect(footer.y).toBeGreaterThanOrEqual(header.y + header.height)
      expect(footer.y).toBeLessThan(size.height)
      await expect(contactOf(page)).toBeInViewport()
    })
  }

  test('is clear at the top of the page and solid after scrolling', async ({ page }) => {
    await open(page, '/design/frame', WIDE)
    await makeLong(page)
    await expect.poll(() => solidity(headerOf(page))).toBe(0)
    await page.evaluate(() => window.scrollTo({ top: 800, behavior: 'instant' }))
    await expect.poll(() => solidity(headerOf(page))).toBeGreaterThanOrEqual(0.8)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await expect.poll(() => solidity(headerOf(page))).toBe(0)
  })

  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`has its green line and blurs what is behind it after scrolling, and not at the top: ${reducedMotion}`, async ({
      page,
      browserName,
    }) => {
      await page.emulateMedia({ reducedMotion })
      await visit(page, '/design/frame', WIDE)
      await makeLong(page)
      // Sharp stripes behind an empty part of the header.
      await page.evaluate(() => {
        const stripes = document.createElement('div')
        stripes.style.cssText = `position: absolute; left: 0; top: 0; width: 60px; height: 3000px;
          background: repeating-linear-gradient(90deg, #fff 0 4px, #000 4px 8px)`
        document.querySelector('main')!.append(stripes)
      })
      const { height } = (await headerOf(page).boundingBox())!
      const look = async () => {
        const picture = await page.screenshot({ scale: 'css', clip: { x: 0, y: 0, width: 60, height } })
        const row = (y: number) => Array.from({ length: 16 }, (_, x): [number, number] => [x + 22, y])
        const behind = (await coloursAt(page, picture, row(height / 2))).map(([, green]) => green)
        const line = await coloursAt(page, picture, row(height - 1))
        return {
          stripes: Math.max(...behind) - Math.min(...behind),
          brightest: Math.max(...behind),
          green: Math.min(...line.map(([red, green]) => green - red)),
        }
      }
      await expect.poll(async () => (await look()).stripes, 'of 255, at the top').toBeGreaterThan(200)
      expect((await look()).green, 'the line at the top').toBeLessThan(5)

      await page.evaluate(() => window.scrollTo({ top: 800, behavior: 'instant' }))
      await expect.poll(() => solidity(headerOf(page))).toBeGreaterThanOrEqual(0.8)
      const down = await look()
      expect.soft(down.brightest, 'the surface is dark').toBeLessThan(70)
      // Playwright's Firefox and WebKit paint no backdrop-filter at all.
      if (browserName === 'chromium') {
        expect.soft(down.stripes, 'the stripes are blurred').toBeLessThan(15)
      }
      expect.soft(down.green, 'the line is green').toBeGreaterThan(30)
    })
  }
})

test.describe('scenario 3: the header and menu on a phone', () => {
  for (const width of PHONE_WIDTHS) {
    for (const { path, nav } of FRAMES) {
      test(`${path} at ${width} pixels has one row, and every section in the menu`, async ({ page }) => {
        await open(page, path, { width, height: 844 })
        await expect(mainNav(page)).toBeHidden()
        await expect(logoOf(page)).toContainText('EG')
        await expect(phoneOf(page)).toBeVisible()
        await expect(contactOf(page)).toBeVisible()
        await expectOneRow(page, [logoOf(page), phoneOf(page), contactOf(page), menuButton(page)])
        await expectNoSidewaysScroll(page)

        await openMenu(page)
        await expectAllSections(menuOf(page), nav)
        await expectNoSidewaysScroll(page)
      })
    }
  }

  test('the main controls are 44 pixels high, and every header and footer link at least 24', async ({
    page,
  }) => {
    await open(page, '/design/frame', PHONE)
    for (const control of [contactOf(page), menuButton(page)]) {
      expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    }
    for (const area of [headerOf(page), footerOf(page)]) {
      for (const link of await area.getByRole('link').all()) {
        const box = await link.boundingBox()
        expect(Math.min(box?.width ?? 0, box?.height ?? 0), `${link}`).toBeGreaterThanOrEqual(24)
      }
    }
  })
})

test.describe('scenario 4: the open phone menu', () => {
  test("shows each section's name in its gradient", async ({ page }) => {
    await visit(page, '/design/frame', PHONE)
    await openMenu(page)
    await settled(page)
    for (const [label, tone] of TONES) {
      const name = menuOf(page).getByText(label, { exact: true }).first()
      await name.scrollIntoViewIfNeeded()
      expectTone(await paintedShares(page, name), tone, 0.05, label)
    }
  })

  test('leaves no gap at the edge of the screen while it springs in', async ({ page }) => {
    await visit(page, '/design/frame', PHONE)
    // Whatever shows beside the menu is pink; the menu does not fade in, so that nothing shines through it.
    await page.addStyleTag({
      content: `[data-slot="sheet-overlay"] { background: #ff00ff !important; opacity: 1 !important }
        [role="dialog"] { opacity: 1 !important; transition-duration: 20s !important; animation-duration: 20s !important }`,
    })
    // Stops the movement at its start, so that it can be looked at step by step. It is slow, so that a busy
    // machine cannot miss it.
    await page.evaluate(() => {
      const hold = () => {
        const moves = document.querySelector('[role="dialog"]')?.getAnimations() ?? []
        for (const move of moves) move.pause()
        if (moves.length > 0) document.documentElement.dataset.held = ''
        else requestAnimationFrame(hold)
      }
      hold()
    })
    await menuButton(page).click()
    await expect(page.locator('html[data-held]')).toBeAttached()

    for (let step = 0; step < 20; step++) {
      await menuOf(page).evaluate((menu, part) => {
        for (const move of menu.getAnimations()) {
          move.currentTime = Number(move.effect?.getComputedTiming().endTime) * part
        }
      }, step / 20)
      const edge = await page.screenshot({
        animations: 'allow',
        clip: { x: PHONE.width - 4, y: PHONE.height / 2, width: 4, height: 8 },
      })
      expect(await pinkIn(page, edge), `beside the menu, ${step * 5}% of the way`).toBe(0)
    }
  })

  test('keeps the keyboard and screen reader inside', async ({ page }) => {
    await open(page, '/design/frame', PHONE)
    await openMenu(page)
    // The page behind is hidden from screen readers.
    await expect(headerOf(page)).toHaveCount(0)
    await expect(page.getByRole('main')).toHaveCount(0)

    const inside = () => menuOf(page).evaluate((menu) => menu.contains(document.activeElement))
    await expect.poll(inside).toBe(true)
    const stops = await menuOf(page).locator('a, button').count()
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let i = 0; i < stops + 2; i++) {
        await page.keyboard.press(key)
        await expect.poll(inside, `${key} number ${i + 1}`).toBe(true)
      }
    }
  })

  test('stops the page behind from scrolling or responding', async ({ page, isMobile }) => {
    await open(page, '/design/frame', PHONE)
    await makeLong(page)
    const logo = await logoOf(page).boundingBox()
    if (!logo) throw new Error('the logo is not shown')
    await openMenu(page)

    await tryToScroll(page, isMobile)
    // Long enough for a scroll to have started.
    await page.waitForTimeout(500)
    expect(await scrolled(page)).toBe(0)
    const reached = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.closest('header, main, footer') !== null,
      [logo.x + logo.width / 2, logo.y + logo.height / 2] as const,
    )
    expect(reached, 'the logo behind the menu can still be pressed').toBe(false)

    await page.keyboard.press('Escape')
    await expect(menuOf(page)).toBeHidden()
    await expectScrolls(page, isMobile)
  })

  for (const { how, close } of [
    { how: 'Escape', close: (page: Page) => page.keyboard.press('Escape') },
    {
      how: 'the close button',
      close: (page: Page) => menuOf(page).getByRole('button', { name: 'Close' }).click(),
    },
  ]) {
    test(`${how} closes it, and focus returns to the menu button`, async ({ page }) => {
      await open(page, '/design/frame', PHONE)
      await openMenu(page)
      await close(page)
      await expect(menuOf(page)).toBeHidden()
      await expect(menuButton(page)).toBeFocused()
    })
  }

  test('choosing a link closes it, opens that page and gives the focus back to the menu button', async ({
    page,
  }) => {
    await open(page, '/', PHONE)
    await openMenu(page)
    await menuOf(page).getByRole('link', { name: 'Contact', exact: true }).click()
    await expect(page).toHaveURL('/contact')
    await expect(page.getByRole('heading', { level: 1, name: 'Contact us' })).toBeVisible()
    await expect(menuOf(page)).toBeHidden()
    // Otherwise the Tab key would begin again at the top of the page.
    await expect(menuButton(page)).toBeFocused()
  })

  test('Back and Forward close it, and the page they lead to can be used', async ({ page }) => {
    await visit(page, '/', PHONE)
    await openMenu(page)
    await menuOf(page).getByRole('link', { name: 'Contact', exact: true }).click()
    await expect(page).toHaveURL('/contact')
    await expect(menuOf(page)).toBeHidden()

    await openMenu(page)
    await page.goBack()
    await expect(page).toHaveURL('/')
    await expect(menuOf(page)).toBeHidden()
    await settled(page)
    await expect(menuButton(page)).toBeFocused()
    await contactOf(page).click({ trial: true })

    await openMenu(page)
    await page.goForward()
    await expect(page).toHaveURL('/contact')
    await expect(menuOf(page)).toBeHidden()
    await settled(page)
    await expect(menuButton(page)).toBeFocused()
    await expect(page.getByRole('heading', { level: 1, name: 'Contact us' })).toBeVisible()
  })

  test("choosing the current page's own link closes it, and focus returns to the menu button", async ({
    page,
  }) => {
    await open(page, '/contact', PHONE)
    await openMenu(page)
    await menuOf(page).getByRole('link', { name: 'Contact', exact: true }).click()
    await expect(menuOf(page)).toBeHidden()
    await expect(page).toHaveURL('/contact')
    await expect(menuButton(page)).toBeFocused()
  })
})

test.describe('scenario 5: the current section', () => {
  test('is marked in the wide menu, for the eye and for screen readers', async ({ page }) => {
    await visit(page, '/design/frame', WIDE)
    for (const [label] of TONES) {
      const section = sectionButton(page, label)
      const { panel, entries } = childrenOf(label)
      await goAsIf(page, '/design/frame')
      await expect(mainNav(page).locator('[aria-current]')).toHaveCount(0)
      await settled(page)
      const plain = await look(section)
      // On its own page and on each page in its drop-down, wherever that page's address is.
      for (const { href } of [panel, ...entries]) {
        await goAsIf(page, href)
        await expect(section, href).toHaveAttribute('aria-current')
        await expect(mainNav(page).locator('[aria-current]'), href).toHaveCount(1)
        await expect.poll(() => look(section), href).not.toEqual(plain)
      }
    }
  })

  test('is marked in the phone menu, for the eye and for screen readers', async ({ page }) => {
    const contact = menuOf(page).getByRole('link', { name: 'Contact', exact: true })
    await open(page, '/', PHONE)
    await openMenu(page)
    await expect(contact).not.toHaveAttribute('aria-current')
    const plain = await look(contact)

    await page.goto('/contact')
    await openMenu(page)
    await expect(contact).toHaveAttribute('aria-current', 'page')
    await expect.poll(() => look(contact)).not.toEqual(plain)
  })

  test('is marked on a section and on the sub-page the visitor is on', async ({ page }) => {
    await open(page, '/design/frame', WIDE)
    await expect(servicesButton(page)).toBeVisible()
    await expect(mainNav(page).locator('[aria-current]')).toHaveCount(0)
    const plain = await look(servicesButton(page))

    await goAsIf(page, '/services/events')
    await expect(servicesButton(page)).toHaveAttribute('aria-current')
    await expect.poll(() => look(servicesButton(page))).not.toEqual(plain)
    await expect(mainNav(page).locator('[aria-current]')).toHaveCount(1)

    await servicesButton(page).click()
    await expect(dropDownEntry(page, { description: 'Sample: events' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    for (const description of ['Sample: all services', 'Sample: domes']) {
      await expect(dropDownEntry(page, { description })).not.toHaveAttribute('aria-current', 'page')
    }
  })
})

test.describe('scenario 6: a missing phone number', () => {
  for (const path of ['/', '/contact']) {
    test(`${path} says TODO(owner), which is not a link`, async ({ page }) => {
      await open(page, path, WIDE)
      const todos = page.getByText('TODO(owner): phone number').filter({ visible: true })
      await expect(phoneOf(page)).toBeVisible()
      for (const todo of await todos.all()) {
        await expect(todo.locator('xpath=ancestor-or-self::*[self::a or self::button]')).toHaveCount(0)
      }
      await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)
    })
  }
})

test.describe('scenario 7: the footer', () => {
  for (const { path, nav } of FRAMES) {
    test(`${path} has the business name, every section, the contact details and the profiles`, async ({
      page,
    }) => {
      await open(page, path, WIDE)
      const footer = footerOf(page)
      await footer.scrollIntoViewIfNeeded()
      await expect(footer).toContainText('E.G. Sound & Lighting')
      const logo = footer.locator('img[src*="eg-wordmark"]')
      await expect(logo).toBeVisible()
      await expect
        .poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth))
        .toBeGreaterThan(0)
      await expect(footer.getByText('TODO(owner): phone number')).toBeVisible()
      await expect(footer.getByText('TODO(owner): email address')).toBeVisible()

      const menu = footer.getByRole('navigation', { name: 'Footer' })
      for (const { label, href } of linksOf(nav)) {
        const link = menu.getByRole('link', { name: label, exact: true })
        await expect(link).toBeVisible()
        await expect(link).toHaveAttribute('href', href)
      }

      await expect(footer.getByRole('link', { name: /Facebook/ })).toHaveAttribute(
        'href',
        'https://www.facebook.com/egsoundlighting',
      )
      await expect(footer.getByRole('link', { name: /Instagram/ })).toHaveAttribute(
        'href',
        'https://instagram.com/e.g._sound_and_lighting/',
      )
      // Only the confirmed profiles.
      await expect(footer.locator('a[href^="http"]')).toHaveCount(2)
    })
  }
})

test.describe("the footer's columns", () => {
  for (const { width, columns } of [
    { width: 1440, columns: 4 },
    { width: 768, columns: 2 },
    { width: 390, columns: 1 },
  ]) {
    test(`stand ${columns} beside each other at ${width} pixels`, async ({ page }) => {
      await open(page, '/design/frame', { width, height: 900 })
      const footer = footerOf(page)
      await expect(footer.getByRole('heading', { name: 'Services', exact: true })).toBeVisible()
      const lefts = [await footer.locator('img[src*="eg-wordmark"]').boundingBox()]
      for (const title of await footer.getByRole('heading').all()) lefts.push(await title.boundingBox())
      const edges = lefts.map((box) => box?.x ?? 0).toSorted((a, b) => a - b)
      const distinct = edges.filter((x, i) => i === 0 || x - edges[i - 1]! > 8)
      expect(distinct, 'where the columns start').toHaveLength(columns)
    })
  }
})

test.describe('scenario 8: a section with sub-pages', () => {
  test.beforeEach(({ page }) => open(page, '/design/frame', WIDE))

  const expectOpen = async (page: Page) => {
    await expect(servicesButton(page)).toHaveAttribute('aria-expanded', 'true')
    for (const entry of subEntries) await expect(dropDownEntry(page, entry)).toBeVisible()
  }
  const expectClosed = async (page: Page) => {
    await expect(servicesButton(page)).toHaveAttribute('aria-expanded', 'false')
    for (const entry of subEntries) await expect(dropDownEntry(page, entry)).toBeHidden()
  }

  test('opens on a click or tap, with its own page first and each entry described', async ({
    page,
    hasTouch,
  }) => {
    await expectClosed(page)
    if (hasTouch) await servicesButton(page).tap()
    else await servicesButton(page).click()
    await expectOpen(page)
    // The entries are measured one by one, so the panel must stand still.
    await settled(page)

    const tops: number[] = []
    for (const entry of subEntries) {
      const link = dropDownEntry(page, entry)
      await expect(link).toHaveAttribute('href', entry.href)
      await expect(link).toContainText(entry.label)
      await expect(link).toContainText(entry.description)
      const box = await link.boundingBox()
      if (!box) throw new Error(`${entry.label} is not shown`)
      tops.push(box.y * 10_000 + box.x)
    }
    // In reading order the section's own page comes first.
    expect(Math.min(...tops)).toBe(tops[0])
  })

  for (const [label, tone] of TONES) {
    test(`"${label}" begins with a large ${tone} panel that opens its own page`, async ({ page }) => {
      await sectionButton(page, label).click()
      const { panel, entries } = childrenOf(label)
      const large = dropDownEntry(page, panel)
      await expect(large).toBeVisible()
      await settled(page)

      await expect(large).toContainText(label)
      expectTone(await paintedShares(page, large), tone, 0.2, 'the panel')
      for (const text of [label, panel.description]) {
        expect(await inkOf(large.getByText(text, { exact: true })), text).toBe(BLACK)
      }

      const area = async (link: Locator) => {
        const box = await link.boundingBox()
        if (!box) throw new Error(`${link} is not shown`)
        return { ...box, size: box.width * box.height }
      }
      const first = await area(large)
      expect(entries.length).toBeGreaterThan(0)
      for (const entry of entries) {
        const other = await area(dropDownEntry(page, entry))
        expect(first.size, `beside "${entry.label}"`).toBeGreaterThan(1.5 * other.size)
        expect(first.x + first.width, `beside "${entry.label}"`).toBeLessThanOrEqual(other.x + 0.5)
      }

      await large.click()
      await expect(page).toHaveURL(panel.href)
      await expect(large).toBeHidden()
    })
  }

  test('one section after the other: only the last one is open', async ({ page }) => {
    const [audio, lighting] = [childrenOf('Audio Equipment'), childrenOf('Lighting Systems')]
    await sectionButton(page, 'Audio Equipment').click()
    await expect(dropDownEntry(page, audio.panel)).toBeVisible()
    await sectionButton(page, 'Lighting Systems').click()
    await expect(dropDownEntry(page, lighting.panel)).toBeVisible()
    await expect(dropDownEntry(page, audio.panel)).toBeHidden()
    await expect(sectionButton(page, 'Audio Equipment')).toHaveAttribute('aria-expanded', 'false')
  })

  for (const key of ['Enter', 'Space']) {
    test(`opens on ${key}, and Escape closes it with focus back on its name`, async ({ page }) => {
      await servicesButton(page).focus()
      await page.keyboard.press(key)
      await expectOpen(page)
      await page.keyboard.press('Escape')
      await expectClosed(page)
      await expect(servicesButton(page)).toBeFocused()
    })
  }

  test('a click elsewhere closes it, and focus returns to its name', async ({ page }) => {
    await makeLong(page)
    await servicesButton(page).click()
    await expectOpen(page)
    const { x, y } = await emptySpot(page)
    await page.mouse.click(x, y)
    await expectClosed(page)
    await expect(servicesButton(page)).toBeFocused()
  })

  test('does not open on hover', async ({ page, hasTouch }) => {
    test.skip(hasTouch, 'a phone has no hover')
    await servicesButton(page).hover()
    // Longer than any delay before a hover menu opens.
    await page.waitForTimeout(1_000)
    await expectClosed(page)
    await servicesButton(page).click()
    await expectOpen(page)
  })

  test('an entry opens the page it names, and the drop-down closes', async ({ page }) => {
    await servicesButton(page).click()
    await dropDownEntry(page, { description: 'Sample: domes' }).click()
    await expect(page).toHaveURL('/services/domes')
    await expect(dropDownEntry(page, { description: 'Sample: domes' })).toBeHidden()
  })
})

test.describe('edge cases', () => {
  for (const width of [1920, 1440, FOLD, FOLD - 1, 1024, 820, 768, ...PHONE_WIDTHS]) {
    test(`nothing scrolls sideways and every section is within reach at ${width} pixels`, async ({
      page,
    }) => {
      // Four pages, each with its menu.
      test.setTimeout(90_000)
      for (const { path, nav } of FRAMES) {
        await open(page, path, { width, height: 900 })
        await expect(contactOf(page)).toBeInViewport({ ratio: 1 })
        await expect(phoneOf(page)).toBeInViewport({ ratio: 1 })
        await expectNoSidewaysScroll(page)
        // One fold width for every page, whether the places are filled or not.
        if (width >= FOLD) {
          await expect(menuButton(page)).toBeHidden()
          await expectWideMenu(page, nav)
        } else {
          await expect(mainNav(page)).toBeHidden()
          await openMenu(page)
          await expectAllSections(menuOf(page), nav)
        }
      }
    })
  }

  test('widening the window just past the fold closes the open menu, and the page scrolls again', async ({
    page,
    isMobile,
  }) => {
    await open(page, '/design/frame', { width: FOLD - 1, height: 844 })
    await makeLong(page)
    await openMenu(page)
    await page.setViewportSize({ width: FOLD, height: 844 })
    await expect(menuOf(page)).toBeHidden()
    await expect(mainNav(page)).toBeVisible()
    await expect(page.getByRole('main')).toBeVisible()
    await expectScrolls(page, isMobile)
  })

  test('on a phone held sideways the header stays low and the whole menu can be reached', async ({
    page,
  }) => {
    await open(page, '/design/frame', SIDEWAYS)
    const header = await headerOf(page).boundingBox()
    expect(header?.height).toBeLessThanOrEqual(SIDEWAYS.height / 4)
    await expectNoSidewaysScroll(page)

    await openMenu(page)
    await expectAllSections(menuOf(page), sampleNav)
    const last = menuOf(page).getByRole('link', { name: 'Contact', exact: true })
    await last.scrollIntoViewIfNeeded()
    await expect(last).toBeInViewport({ ratio: 1 })
    await last.click()
    await expect(page).toHaveURL('/contact')
  })
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  for (const { path, nav } of FRAMES) {
    test(`${path} on a phone: a "Menu" link leads to every section`, async ({ page }) => {
      await open(page, path, PHONE)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(phoneOf(page)).toBeVisible()
      await expect(contactOf(page)).toBeVisible()
      // A button that can do nothing would mislead.
      await expect(menuButton(page)).toBeHidden()

      const menu = footerOf(page).getByRole('navigation', { name: 'Footer' })
      await makeLong(page)
      await expect(menu).not.toBeInViewport()
      await headerOf(page).getByRole('link', { name: 'Menu', exact: true }).click()
      const entries = linksOf(nav)
      for (const [i, { label, href }] of entries.entries()) {
        const link = menu.getByRole('link', { name: label, exact: true })
        await expect(link).toBeVisible()
        await expect(link).toHaveAttribute('href', href)
        if (i === 0) await expect(link).toBeInViewport()
      }
    })
  }

  test('the contact button still leads to the contact page', async ({ page }) => {
    await open(page, '/', PHONE)
    await contactOf(page).click()
    await expect(page).toHaveURL('/contact')
    await expect(page.getByRole('heading', { level: 1, name: 'Contact us' })).toBeVisible()
  })

  test('the contact page shows the phone, email and profiles, and no placeholder', async ({ page }) => {
    await open(page, '/contact', PHONE)
    const main = page.getByRole('main')
    // The settings have neither yet; settings-change.spec.ts has both.
    await expect(main.getByText('TODO(owner): phone number')).toBeVisible()
    await expect(main.getByText('TODO(owner): email address')).toBeVisible()
    for (const [name, host] of [
      ['Facebook', /^https:\/\/www\.facebook\.com\//],
      ['Instagram', /^https:\/\/instagram\.com\//],
    ] as const) {
      const profile = main.getByRole('link', { name })
      await expect(profile).toBeVisible()
      await expect(profile).toHaveAttribute('href', host)
    }
    await expect(main.locator('[data-slot="skeleton"]')).toHaveCount(0)
  })

  test('a wide screen has every section in the footer', async ({ page }) => {
    await open(page, '/design/frame', WIDE)
    const menu = footerOf(page).getByRole('navigation', { name: 'Footer' })
    for (const { label } of linksOf(sampleNav)) {
      await expect(menu.getByRole('link', { name: label, exact: true })).toBeVisible()
    }
  })
})
