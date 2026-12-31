import { expect, test } from '@playwright/test'

// The home page, and what is left of the framework's starter (T040, moved from shell.spec.ts; FR-017).
// Until T049 builds the original home page it has the name, the tagline and the contact button.

const NAME = 'E.G. Sound & Lighting'

test.describe('the home page', () => {
  const TAGLINE = 'Creating Experiences for People to Experience Creation'

  test.beforeEach(async ({ page }) => {
    expect((await page.goto('/'))?.status()).toBe(200)
  })

  test('has the name, the tagline and the contact button, and nothing made up', async ({ page }) => {
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1, name: NAME })).toBeVisible()
    await expect(main.getByText(TAGLINE)).toBeVisible()
    await expect(main.getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', '/contact')

    const lines = (await main.innerText())
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && line !== NAME && !line.startsWith('TODO(owner)'))
    expect(lines.toSorted()).toEqual(['Contact us', TAGLINE])
  })

  test('has no stage: no beams, no blended light and nothing upside down', async ({ page }) => {
    const left = await page.getByRole('main').evaluate((main) =>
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

test.describe("what is left of the framework's starter", () => {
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
