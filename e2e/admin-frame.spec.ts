import { expect, test, type Locator, type Page } from '@playwright/test'
import { rgb } from '../tests/design/colour'
import { CONTRACT } from '../tests/design/css'
import { expectNoSidewaysScroll } from './support/layout'
import { expectApproved } from './support/picture'
import { brightest } from './support/pixels'
import { settled, visit } from './support/visit'

// The admin frame with its samples: User Story 5 (T033; FR-007, FR-016, FR-026). The suites that go through
// PAGES and OVERLAYS check the page and its open menu as they do every other: the skip link, the Tab key,
// WCAG, widths, movement and the picture of the whole page.

const SAMPLE = '/design/admin'
/** Nine more sections make the menu of the sample as long as the real one. */
const section = (number: number) => ({
  href: `${SAMPLE}/sample-${number}`,
  name: `Sample section ${number}`,
})
/** The menu of the sample, in this order, all of them real pages. `/design` is also the start of SAMPLE. */
const ITEMS = [
  '/design',
  SAMPLE,
  '/design/frame',
  ...[4, 5, 6, 7, 8, 9, 10, 11, 12].map((number) => section(number).href),
]

const WIDE = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }
/** Too low for the whole menu. */
const LOW = { width: 1280, height: 500 }
const LOW_PHONE = { width: 390, height: 500 }
/** From here on the menu stands beside the content. */
const FOLD = 1024

const contentOf = (page: Page) => page.getByRole('main')
const titleOf = (page: Page) => page.getByRole('heading', { level: 1 })
/** What a screen reader finds, so a menu that is folded away does not count. */
const navOf = (place: Page | Locator) => place.getByRole('navigation')
const menuButton = (page: Page) => page.getByRole('button', { name: 'Menu', exact: true })
const menuOf = (page: Page) => page.getByRole('dialog', { name: 'Menu' })
const itemOf = (place: Page | Locator, href: string) => navOf(place).locator(`a[href="${href}"]`)
const wayBack = (place: Page | Locator) => place.getByRole('link', { name: 'Back to website' })

async function openMenu(page: Page) {
  await menuButton(page).click()
  await expect(menuOf(page)).toBeVisible()
  await settled(page)
}

async function boxOf(element: Locator) {
  const box = await element.boundingBox()
  if (!box) throw new Error(`${element} is not shown`)
  return { left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height }
}

/** As following a link to a page that does not exist yet: Next.js follows the address bar. */
const goAsIf = (page: Page, href: string) =>
  page.evaluate((address) => window.history.pushState(null, '', address), href)

/** The items that are marked as current, by address. */
const marked = (place: Page | Locator) =>
  navOf(place)
    .locator('a[aria-current]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')))

/** How far the list around this item has been scrolled. */
const scrolled = (item: Locator) =>
  item.evaluate((node) => {
    for (let part = node.parentElement; part && part !== document.body; part = part.parentElement) {
      const scrolls = /auto|scroll/.test(getComputedStyle(part).overflowY)
      if (scrolls && part.scrollHeight > part.clientHeight) return part.scrollTop
    }
    throw new Error('nothing around the menu scrolls')
  })

/** The page of this section is shown, under its own name. */
async function expectSection(page: Page, { href, name }: ReturnType<typeof section>) {
  await expect(page).toHaveURL(href)
  await expect(titleOf(page)).toHaveText(name)
  await expect(page).toHaveTitle(`${name} | E.G. Sound & Lighting`)
}

/** What marks an item apart from its words. */
const look = (item: Locator) =>
  item.evaluate((node) =>
    [undefined, '::before', '::after'].map((part) => {
      const style = getComputedStyle(node, part)
      return [
        style.content,
        style.color,
        style.backgroundColor,
        style.fontWeight,
        style.textDecorationLine,
        style.borderLeft,
        style.borderBottom,
        style.outline,
        style.boxShadow,
      ].join(' ')
    }),
  )

test.describe('scenario 1: on a wide screen', () => {
  for (const width of [WIDE.width, FOLD]) {
    test(`one side menu stands beside the content at ${width} pixels`, async ({ page }) => {
      await visit(page, SAMPLE, { width, height: 900 })
      await expect(navOf(page)).toHaveCount(1)
      await expect(navOf(page)).toHaveAccessibleName('Admin')
      await expect(menuButton(page)).toBeHidden()
      for (const href of ITEMS) await expect(itemOf(page, href)).toBeInViewport({ ratio: 1 })

      const [menu, content] = [await boxOf(navOf(page)), await boxOf(contentOf(page))]
      expect(menu.right, 'the menu lies on the content').toBeLessThanOrEqual(content.left + 0.5)
      expect(menu.top, 'the menu stands below the content').toBeLessThan(content.bottom)
      expect(content.top, 'the menu stands above the content').toBeLessThan(menu.bottom)
    })
  }

  test('there is one title, with the action of the page beside it', async ({ page }) => {
    await visit(page, SAMPLE, WIDE)
    await expect(titleOf(page)).toHaveCount(1)
    await expect(titleOf(page)).toHaveText('Sample admin page')
    const title = await boxOf(titleOf(page))
    const action = await boxOf(page.getByRole('button', { name: 'Sample action' }))
    expect(action.left).toBeGreaterThanOrEqual(title.right - 0.5)
    expect(action.top).toBeLessThan(title.bottom)
    expect(title.top).toBeLessThan(action.bottom)
  })

  test('every item leads to a page that exists, and one link back to the public site', async ({ page }) => {
    await visit(page, SAMPLE, WIDE)
    const hrefs = await navOf(page)
      .getByRole('link')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''))
    expect(hrefs).toEqual(expect.arrayContaining(ITEMS))
    for (const href of new Set(hrefs)) {
      expect((await page.request.get(href)).status(), `the answer for "${href}"`).toBe(200)
    }
    await expect(wayBack(page)).toHaveCount(1)
    await wayBack(page).click()
    await expect(page).toHaveURL('/')
  })

  test('the current section is marked, also on the pages below it, and no other', async ({ page }) => {
    await visit(page, SAMPLE, WIDE)
    await expect(itemOf(page, SAMPLE)).toHaveAttribute('aria-current', 'page')
    // The address of the first item is the start of this one too, as "/admin" is of "/admin/orders".
    for (const [address, section] of [
      [SAMPLE, SAMPLE],
      [`${SAMPLE}/sample/42`, SAMPLE],
      // Begins with the same letters, but is not below it.
      [`${SAMPLE}istrators`, '/design'],
      ['/design', '/design'],
    ] as const) {
      await goAsIf(page, address)
      await expect.poll(() => marked(page), address).toEqual([section])
    }
  })

  for (const forcedColors of ['none', 'active'] as const) {
    test(`the mark can be seen, with forced colours: ${forcedColors}`, async ({ page }) => {
      await page.emulateMedia({ forcedColors })
      await visit(page, SAMPLE, WIDE)
      const current = await look(itemOf(page, SAMPLE))
      await goAsIf(page, '/design/frame')
      await expect.poll(() => marked(page)).toEqual(['/design/frame'])
      await settled(page)
      expect(await look(itemOf(page, SAMPLE))).not.toEqual(current)
    })
  }
})

test.describe('the menu stays while the page changes', () => {
  const chosen = section(8)

  for (const how of ['pointer', 'keyboard'] as const) {
    test(`choosing an item by ${how} keeps the menu, its place and the focus`, async ({ page }) => {
      await visit(page, SAMPLE, LOW)
      await expect(titleOf(page)).toHaveText('Sample admin page')
      await expect(page).not.toHaveTitle(/Sample section/)
      const item = itemOf(page, chosen.href)
      await expect(item).toBeVisible()
      if (how === 'pointer') {
        // Neither at the start of the list nor at its end.
        await item.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
      } else {
        await itemOf(page, section(4).href).focus()
        for (const number of [5, 6, 7, 8]) {
          await page.keyboard.press('Tab')
          await expect(itemOf(page, section(number).href)).toBeFocused()
        }
      }
      await expect(item).toBeInViewport({ ratio: 1 })
      const before = await scrolled(item)
      expect(before, 'the list has been scrolled').toBeGreaterThan(0)
      // Only the same element still has this afterwards.
      await navOf(page).evaluate((nav) => nav.setAttribute('data-kept', ''))

      if (how === 'pointer') await item.click()
      else await page.keyboard.press('Enter')
      await expectSection(page, chosen)
      await settled(page)
      await expect(navOf(page), 'the menu is a new one').toHaveAttribute('data-kept')
      expect(await marked(page)).toEqual([chosen.href])
      await expect(item).toBeInViewport({ ratio: 1 })
      expect(await scrolled(item)).toBe(before)
      await expect(item).toBeFocused()
    })

    test(`on a phone the focus goes to the button when an item is chosen by ${how}`, async ({ page }) => {
      await visit(page, SAMPLE, LOW_PHONE)
      await openMenu(page)
      const item = itemOf(menuOf(page), chosen.href)
      await expect(item).toBeVisible()
      await item.focus()
      if (how === 'pointer') await item.click()
      else await page.keyboard.press('Enter')
      await expectSection(page, chosen)
      await expect(menuOf(page)).toBeHidden()
      await settled(page)
      await expect(menuButton(page)).toBeFocused()
    })
  }

  for (const size of [LOW, LOW_PHONE]) {
    test(`only its list scrolls, at ${size.width} by ${size.height}`, async ({ page }) => {
      await visit(page, SAMPLE, size)
      const folded = size === LOW_PHONE
      if (folded) await openMenu(page)
      const place = folded ? menuOf(page) : page
      const fixed = [
        page.getByText('EG', { exact: true }).filter({ visible: true }),
        wayBack(place),
        ...(folded ? [menuOf(page).getByRole('button', { name: 'Close' })] : []),
      ]
      const [first, last] = [itemOf(place, ITEMS[0]!), itemOf(place, ITEMS.at(-1)!)]
      await expect(last).toBeVisible()
      for (const [shown, away] of [
        [first, last],
        [last, first],
      ] as const) {
        await shown.evaluate((node) => node.scrollIntoView({ block: 'nearest', behavior: 'instant' }))
        await expect(shown).toBeInViewport({ ratio: 1 })
        await expect(away).not.toBeInViewport({ ratio: 1 })
        for (const part of fixed) await expect(part).toBeInViewport({ ratio: 1 })
      }
      expect(await scrolled(last)).toBeGreaterThan(0)
    })
  }
})

test.describe('scenario 2: on a tablet or phone', () => {
  for (const width of [FOLD - 1, 768, PHONE.width, 320]) {
    test(`the menu is folded away and the content has the full width at ${width} pixels`, async ({
      page,
    }) => {
      await visit(page, SAMPLE, { width, height: 844 })
      await expect(menuButton(page)).toBeInViewport({ ratio: 1 })
      await expect(navOf(page)).toHaveCount(0)
      const content = await boxOf(contentOf(page))
      // Room for a margin, not for a menu.
      expect(content.left).toBeLessThanOrEqual(32)
      expect(content.right).toBeGreaterThanOrEqual(width - 32)
    })
  }

  test('the button opens it as a dialog, the only menu there is, with everything in it', async ({ page }) => {
    await visit(page, SAMPLE, PHONE)
    await openMenu(page)
    await expect(navOf(page)).toHaveCount(1)
    await expect(navOf(menuOf(page))).toHaveAccessibleName('Admin')
    // The page behind is hidden from screen readers.
    await expect(contentOf(page)).toHaveCount(0)
    await expect.poll(() => menuOf(page).evaluate((menu) => menu.contains(document.activeElement))).toBe(true)

    for (const href of ITEMS) await expect(itemOf(menuOf(page), href)).toBeVisible()
    expect(await marked(menuOf(page))).toEqual([SAMPLE])
    await expect(wayBack(menuOf(page))).toHaveAttribute('href', '/')
  })

  for (const { how, close } of [
    { how: 'Escape', close: (page: Page) => page.keyboard.press('Escape') },
    {
      how: 'a press outside',
      close: async (page: Page) => {
        const { left, right } = await boxOf(menuOf(page))
        // In the middle of the wider strip beside it.
        const x = left > PHONE.width - right ? left / 2 : (right + PHONE.width) / 2
        await page.mouse.click(x, PHONE.height / 2)
      },
    },
    {
      // Nothing loads then, so only the menu itself can close it.
      how: "choosing the current page's own item",
      close: (page: Page) => itemOf(menuOf(page), SAMPLE).click(),
    },
  ]) {
    test(`${how} closes it, and the focus returns to the button`, async ({ page }) => {
      await visit(page, SAMPLE, PHONE)
      await openMenu(page)
      await close(page)
      await expect(menuOf(page)).toBeHidden()
      await expect(menuButton(page)).toBeFocused()
      await expect(page).toHaveURL(SAMPLE)
    })
  }

  test('choosing another item opens its page, without the menu', async ({ page }) => {
    await visit(page, SAMPLE, PHONE)
    await openMenu(page)
    await itemOf(menuOf(page), '/design/frame').click()
    await expect(page).toHaveURL('/design/frame')
    await expect(menuOf(page)).toBeHidden()
  })

  test('Back and Forward close it, and the page they lead to can be used', async ({ page }) => {
    const other = section(4)
    await visit(page, SAMPLE, PHONE)
    await openMenu(page)
    await itemOf(menuOf(page), other.href).click()
    await expectSection(page, other)
    await expect(menuOf(page)).toBeHidden()

    await openMenu(page)
    await page.goBack()
    await expect(page).toHaveURL(SAMPLE)
    await expect(menuOf(page)).toBeHidden()
    await settled(page)
    await expect(menuButton(page)).toBeFocused()
    await expect(titleOf(page)).toHaveText('Sample admin page')
    await page.getByRole('button', { name: 'Sample action' }).click({ trial: true })

    await openMenu(page)
    await page.goForward()
    await expectSection(page, other)
    await expect(menuOf(page)).toBeHidden()
    await settled(page)
    await expect(menuButton(page)).toBeFocused()
  })

  test('widening the window past the fold closes the open menu and leaves one', async ({ page }) => {
    await visit(page, SAMPLE, { width: FOLD - 1, height: 844 })
    await openMenu(page)
    await page.setViewportSize({ width: FOLD, height: 844 })
    await expect(menuOf(page)).toBeHidden()
    await expect(contentOf(page)).toBeVisible()
    await expect(navOf(page)).toHaveCount(1)
    await expect(navOf(page)).toBeVisible()
  })

  test('the action goes below the title where there is no room beside it', async ({ page }) => {
    await visit(page, SAMPLE, { width: 320, height: 844 })
    const action = page.getByRole('button', { name: 'Sample action' })
    expect((await boxOf(action)).top).toBeGreaterThanOrEqual((await boxOf(titleOf(page))).bottom - 0.5)
    await expect(action).toBeInViewport({ ratio: 1 })
  })

  for (const width of [PHONE.width, 320]) {
    test(`the table fits at ${width} pixels, without scrolling sideways`, async ({ page }) => {
      await visit(page, SAMPLE, { width, height: 844 })
      const table = contentOf(page).getByRole('table')
      await expect(table).toHaveCount(1)
      // Fewer would fit without any care.
      expect(await table.getByRole('columnheader').count()).toBeGreaterThanOrEqual(4)
      const cells = table.getByRole('cell')
      expect(await cells.count()).toBeGreaterThan(0)
      for (const cell of await cells.all()) await expect(cell).toBeVisible()

      const tooWide = await table.evaluate((element) => {
        const found: string[] = []
        const name = (part: Element) => `<${part.tagName.toLowerCase()}> ${part.textContent.slice(0, 30)}`
        for (const cell of element.querySelectorAll('tbody :is(th, td)')) {
          const { left, right } = cell.getBoundingClientRect()
          if (left < 0 || right > window.innerWidth) found.push(`${name(cell)} is outside the window`)
          if (cell.scrollWidth > cell.clientWidth + 1) found.push(`${name(cell)} is cut off`)
        }
        // The frames around it, each of which could scroll or hide a part.
        for (let part: Element | null = element; part; part = part.parentElement) {
          if (part.scrollWidth > part.clientWidth + 1) found.push(`${name(part)} is wider than its place`)
        }
        return found
      })
      expect(tooWide).toEqual([])
      await expectNoSidewaysScroll(page)
    })
  }
})

test.describe('on paper', () => {
  // The second is A4, upright.
  for (const width of [1280, 794]) {
    test(`the menu is left out, and the contents have the full width of ${width} pixels`, async ({
      page,
    }) => {
      await visit(page, SAMPLE, { width, height: 900 })
      await page.emulateMedia({ media: 'print' })
      await expect(navOf(page)).toHaveCount(0)
      await expect(wayBack(page)).toBeHidden()
      await expect(menuButton(page)).toBeHidden()
      await expect(titleOf(page)).toBeVisible()
      const content = await boxOf(contentOf(page))
      // Room for a margin, not for a menu.
      expect(content.left).toBeLessThanOrEqual(32)
      expect(content.right).toBeGreaterThanOrEqual(width - 32)
    })
  }
})

test.describe('scenario 3: no admin page can be reached without signing in', () => {
  test('the frame is only on the reference pages, and /admin leads to signing in', async ({ page }) => {
    await visit(page, '/design')
    const link = contentOf(page).locator(`a[href="${SAMPLE}"]`)
    await expect(link).toBeVisible()
    await link.click()
    await expect(page).toHaveURL(SAMPLE)
    await expect(titleOf(page)).toHaveText('Sample admin page')
    for (const path of ['/admin', '/admin/orders']) {
      const answer = await page.request.get(path, { maxRedirects: 0 })
      expect(answer.status(), path).toBe(307)
      expect(new URL(answer.headers().location!, page.url()).pathname, path).toBe('/login')
    }
  })
})

test.describe('the look', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  for (const size of [WIDE, PHONE]) {
    test(`the ground is plain black, without the haze, at ${size.width} pixels`, async ({ page }) => {
      await visit(page, SAMPLE, size)
      // Only what lies behind the content is left.
      await page.addStyleTag({ content: 'h1, a, button, nav, main * { visibility: hidden !important }' })
      const { left, right, top, bottom } = await boxOf(contentOf(page))
      const picture = await page.screenshot({
        scale: 'css',
        fullPage: true,
        clip: { x: left, y: top, width: right - left, height: bottom - top },
      })
      expect(await brightest(page, picture)).toEqual(rgb(CONTRACT.get('background')!))
    })
  }

  test('the open menu looks as approved', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a wide screen has no folded menu')
    await visit(page, SAMPLE)
    await openMenu(page)
    await expectApproved(page, 'open-admin-menu', false)
  })
})
