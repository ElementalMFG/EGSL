import { expect, test, type Locator, type Page } from '@playwright/test'
import { sampleNav, siteNav, type NavEntry } from '../lib/navigation/site-nav'
import { expectNoSidewaysScroll, expectOneRow } from './support/layout'

// The public frame, the home page and the contact page: User Story 1 and FR-017 (T014).
// /design/frame is the frame with the sample menu. The stand-in settings hold no phone number or email;
// settings-change.spec.ts covers the header row with a real number in it.

const WIDE = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }
const SIDEWAYS = { width: 844, height: 390 }
const PHONE_WIDTHS = [390, 360, 320]

const FRAMES: { path: string; nav: readonly NavEntry[] }[] = [
  { path: '/', nav: siteNav },
  { path: '/contact', nav: siteNav },
  { path: '/design/frame', nav: sampleNav },
]

const services = sampleNav.find((entry) => entry.children)
if (!services?.children) throw new Error('the sample menu has no section with sub-pages')
const subEntries = services.children

/** Every page a menu names, sub-pages included. */
const linksOf = (nav: readonly NavEntry[]) =>
  nav.flatMap((entry): readonly Pick<NavEntry, 'label' | 'href'>[] => entry.children ?? [entry])

const headerOf = (page: Page) => page.getByRole('banner')
const footerOf = (page: Page) => page.getByRole('contentinfo')
const logoOf = (page: Page) => headerOf(page).getByRole('link', { name: /home$/ })
const contactOf = (page: Page) => headerOf(page).getByRole('link', { name: 'Contact us' })
const phoneOf = (page: Page) =>
  headerOf(page).getByText('TODO(owner): phone number').filter({ visible: true })
const mainNav = (page: Page) => headerOf(page).getByRole('navigation', { name: 'Main' })
const menuButton = (page: Page) => headerOf(page).getByRole('button', { name: 'Menu' })
const menuOf = (page: Page) => page.getByRole('dialog', { name: 'Menu' })
const servicesButton = (page: Page) => mainNav(page).getByRole('button', { name: 'Services' })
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
    test(`${path} shows the logo, every section, the phone number and the contact button`, async ({
      page,
    }) => {
      await open(page, path, WIDE)
      await expect(logoOf(page)).toHaveAttribute('href', '/')
      const wordmark = logoOf(page).getByRole('img')
      await expect(wordmark).toBeVisible()
      await expect
        .poll(() => wordmark.evaluate((image: HTMLImageElement) => image.naturalWidth))
        .toBeGreaterThan(0)

      const sections = mainNav(page).getByRole('link').or(mainNav(page).getByRole('button'))
      await expect(sections).toHaveText(nav.map((entry) => entry.label))
      for (let i = 0; i < nav.length; i++) await expect(sections.nth(i)).toBeVisible()

      await expect(phoneOf(page)).toBeVisible()
      await expect(contactOf(page)).toBeVisible()
      await expect(contactOf(page)).toHaveAttribute('href', '/contact')
      await expect(menuButton(page)).toBeHidden()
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

  test('choosing a link closes it and opens that page', async ({ page }) => {
    await open(page, '/', PHONE)
    await openMenu(page)
    await menuOf(page).getByRole('link', { name: 'Contact', exact: true }).click()
    await expect(page).toHaveURL('/contact')
    await expect(page.getByRole('heading', { level: 1, name: 'Contact us' })).toBeVisible()
    await expect(menuOf(page)).toBeHidden()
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
    await open(page, '/', WIDE)
    const contact = mainNav(page).getByRole('link', { name: 'Contact', exact: true })
    await expect(contact).toBeVisible()
    await expect(mainNav(page).locator('[aria-current]')).toHaveCount(0)
    const plain = await look(contact)

    await page.goto('/contact')
    await expect(contact).toHaveAttribute('aria-current', 'page')
    await expect.poll(() => look(contact)).not.toEqual(plain)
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

    // The sub-pages do not exist yet. Next.js follows the address bar, so the menu sees this one.
    await page.evaluate(() => window.history.pushState(null, '', '/services/events'))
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
  for (const width of [1440, 1280, 1024, 768, ...PHONE_WIDTHS]) {
    test(`nothing scrolls sideways and every section is within reach at ${width} pixels`, async ({
      page,
    }) => {
      for (const { path, nav } of FRAMES) {
        await open(page, path, { width, height: 900 })
        await expect(contactOf(page)).toBeInViewport({ ratio: 1 })
        await expect(phoneOf(page)).toBeInViewport({ ratio: 1 })
        await expectNoSidewaysScroll(page)
        // The spec leaves the width at which the menu folds open; exactly one of the two is there.
        const folded = await menuButton(page).isVisible()
        await expect(mainNav(page)).toBeVisible({ visible: !folded })
        if (folded) {
          await openMenu(page)
          await expectAllSections(menuOf(page), nav)
        }
      }
    })
  }

  test('widening the window with the menu open closes it, and the page scrolls again', async ({
    page,
    isMobile,
  }) => {
    await open(page, '/design/frame', PHONE)
    await makeLong(page)
    await openMenu(page)
    await page.setViewportSize(WIDE)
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

  test('a wide screen has every section in the footer', async ({ page }) => {
    await open(page, '/design/frame', WIDE)
    const menu = footerOf(page).getByRole('navigation', { name: 'Footer' })
    for (const { label } of linksOf(sampleNav)) {
      await expect(menu.getByRole('link', { name: label, exact: true })).toBeVisible()
    }
  })
})

test.describe('the home page and what is left of the starter (FR-017)', () => {
  const NAME = 'E.G. Sound & Lighting'
  const TAGLINE = 'Creating Experiences for People to Experience Creation'

  test('has the logo, the tagline and the contact button, and nothing made up', async ({ page }) => {
    await open(page, '/', WIDE)
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1, name: NAME })).toBeVisible()
    const logo = main.getByRole('img', { name: NAME })
    await expect(logo).toBeVisible()
    await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
    await expect(main.getByText(TAGLINE)).toBeVisible()
    await expect(main.getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', '/contact')

    const lines = (await main.innerText())
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    expect(lines.filter((line) => !line.startsWith('TODO(owner)')).toSorted()).toEqual([
      'Contact us',
      TAGLINE,
    ])
  })

  test('each page has its own title', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(NAME)
    await page.goto('/contact')
    await expect(page).toHaveTitle(`Contact | ${NAME}`)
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
