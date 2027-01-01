import { expect, test, type Locator, type Page } from '@playwright/test'
import { adminNav, inAdminFrame } from './support/frames'
import { PAGES } from './support/pages'

// Every header and footer link leads somewhere (T015; FR-003, SC-003).

const PHONE = { width: 390, height: 844 }
const WIDE = { width: 1440, height: 900 }

/** The address of every link in these places, hidden ones included; '' for a link without one. */
const addresses = async (places: Locator[]) => {
  const found = await Promise.all(
    places.map((place) =>
      place.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? '')),
    ),
  )
  return found.flat()
}

/** Why a link leads nowhere, or null when it leads somewhere. Other sites are not visited. */
async function fault(page: Page, href: string): Promise<string | null> {
  if (/^tel:\+?[0-9]{7,15}$/.test(href) || /^mailto:[^@\s]+@[^@\s]+$/.test(href)) return null
  if (/^https:\/\//.test(href)) return null
  if (!/^[/#]/.test(href) || href === '#') return `"${href}" is not an address`

  const url = new URL(href, page.url())
  const response = await page.request.get(url.href)
  if (response.status() !== 200) return `${href} answers ${response.status()}`
  const html = await response.text()
  // A page that finds out late that it does not exist has already answered 200.
  if (html.includes('NEXT_HTTP_ERROR_FALLBACK;404')) return `${href} is "not found"`
  const id = decodeURIComponent(url.hash.slice(1))
  if (id && !html.includes(`id="${id}"`)) return `${href} has no such place on its page`
  return null
}

async function faults(page: Page, hrefs: string[]) {
  const found = await Promise.all([...new Set(hrefs)].map((href) => fault(page, href)))
  return found.filter((reason) => reason !== null)
}

for (const { path, reference } of PAGES) {
  // /design shows the parts without a frame.
  if (path === '/design') continue

  if (inAdminFrame(path)) {
    test(`every link of the side menu on ${path} leads somewhere, and one back to the site`, async ({
      page,
    }) => {
      for (const size of [WIDE, PHONE]) {
        await page.setViewportSize(size)
        expect((await page.goto(path))?.status()).toBe(200)
        if (size === PHONE) await page.getByRole('button', { name: 'Menu', exact: true }).click()
        await expect(adminNav(page)).toBeVisible()
        await expect(page.getByRole('link', { name: 'Back to website' })).toHaveAttribute('href', '/')
        const hrefs = await addresses([adminNav(page)])
        expect(hrefs).not.toHaveLength(0)
        expect(await faults(page, hrefs)).toEqual([])
      }
    })
    continue
  }

  test(`every header and footer link on ${path} leads somewhere`, async ({ page }) => {
    await page.setViewportSize(WIDE)
    expect((await page.goto(path))?.status()).toBe(200)
    const header = page.getByRole('banner')
    const footer = page.getByRole('contentinfo')
    await expect(header).toBeVisible()
    await expect(footer).toBeVisible()

    let hrefs = await addresses([header, footer])
    if (reference) {
      // The sample menu names pages that do not exist, so only the links outside the menus count.
      const sample = await addresses([
        header.getByRole('navigation', { name: 'Main' }),
        footer.getByRole('navigation', { name: 'Footer' }),
      ])
      expect(sample).not.toHaveLength(0)
      for (const href of sample) hrefs.splice(hrefs.indexOf(href), 1)
    } else {
      await page.setViewportSize(PHONE)
      await header.getByRole('button', { name: 'Menu' }).click()
      const menu = page.getByRole('dialog', { name: 'Menu' })
      await expect(menu).toBeVisible()
      hrefs = [...hrefs, ...(await addresses([menu]))]
    }

    // The logo and the contact button, at least.
    expect(hrefs).toEqual(expect.arrayContaining(['/', '/contact']))
    expect(await faults(page, hrefs)).toEqual([])
  })
}

test('a link that leads nowhere would be reported', async ({ page }) => {
  await page.goto('/')
  expect(await faults(page, ['/', '/no-such-page', '#no-such-place', '#', '', 'javascript:void(0)'])).toEqual(
    [
      '/no-such-page answers 404',
      '#no-such-place has no such place on its page',
      '"#" is not an address',
      '"" is not an address',
      '"javascript:void(0)" is not an address',
    ],
  )
})
