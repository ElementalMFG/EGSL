import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { NodeResult } from 'axe-core'
import { unreadable } from './support/contrast'
import { adminNav, inAdminFrame } from './support/frames'
import { openOverlay, OVERLAYS } from './support/overlays'
import { PAGES } from './support/pages'
import { plant } from './support/pixels'
import { settled, visit } from './support/visit'

// WCAG 2.2 AA on every page at phone and desktop size, closed and with everything open (T026, T054; FR-013,
// SC-001, User Story 3 scenarios 1 and 3).

// Nothing is measured halfway through a fade. motion.spec.ts looks at the movement itself.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

/** Base UI stands an empty, tabbable, hidden element on each side of what is open, to pass focus on. */
const FOCUS_GUARD = 'span[data-base-ui-focus-guard][aria-hidden="true"]:empty'

/** Whether the Tab key, forwards and backwards, stays in what is open for more than a whole round. */
async function keepsFocus(page: Page, inside: string): Promise<boolean> {
  const open = page.locator(inside)
  const stops = await open.locator('a, button, input, select, textarea, [tabindex]').count()
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let i = 0; i < stops + 2; i++) {
      await page.keyboard.press(key)
      // A focus guard passes it on in the next moment.
      const back = await page
        .waitForFunction((open) => document.activeElement?.closest(open), inside, { timeout: 2_000 })
        .catch(() => null)
      if (!back) return false
    }
  }
  return true
}

async function check(page: Page, inside?: string) {
  const { violations, incomplete } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude(FOCUS_GUARD)
    .analyze()
  const contrast = incomplete.filter(({ id }) => id === 'color-contrast').flatMap(({ nodes }) => nodes)
  const crashed = (node: NodeResult) => node.none.find(({ id }) => id === 'error-occurred')
  // Text on a gradient, the haze or beside a glow: axe cannot judge it, so it is measured.
  const faint = await unreadable(
    page,
    contrast
      .filter((node) => !crashed(node))
      .map((node) => ({
        target: node.target.join(' '),
        why: node.any[0]?.data?.messageKey ?? 'no reason given',
      })),
    inside,
  )
  // What axe can neither pass nor fail, in every rule but contrast.
  const open = incomplete
    .filter(({ id }) => id !== 'color-contrast')
    .flatMap(({ id, nodes }) => nodes.filter((node) => !crashed(node)).map((node) => ({ id, node })))
  // The one exception, aria-hidden-focus on what lies behind a dialog: Base UI hides it from screen readers
  // and holds the focus instead of making each link there unreachable. So that is tried out.
  const behind = ({ id, node }: (typeof open)[number]) =>
    id === 'aria-hidden-focus' && /^<[^>]* data-base-ui-inert/.test(node.html)
  const held = inside !== undefined && open.some(behind) && (await keepsFocus(page, inside))
  return {
    undecided: open
      .filter((one) => !(held && behind(one)))
      .map(({ id, node }) => `${id}: ${node.target.join(' ')} ${node.html}`),
    violations: violations.flatMap(({ id, nodes }) =>
      nodes.map((node) => `${id}: ${node.target.join(' ')} ${node.html}`),
    ),
    // axe skips a rule for the whole page when it breaks down on one element, and only mentions it here.
    skipped: incomplete.flatMap(({ id, nodes }) =>
      nodes
        .filter(crashed)
        .map((node) => `${id}, at ${node.target.join(' ')}: ${crashed(node)?.data?.message}`),
    ),
    faint,
  }
}

async function expectAccessible(page: Page, inside?: string) {
  const { violations, skipped, undecided, faint } = await check(page, inside)
  expect.soft(violations, 'WCAG violations').toEqual([])
  expect.soft(skipped, 'rules that axe gave up on for the whole page').toEqual([])
  expect.soft(undecided, 'what axe leaves open').toEqual([])
  expect.soft(faint, 'text that is too faint on what is painted behind it').toEqual([])
}

for (const { path } of PAGES) {
  test(`${path} has no WCAG 2.2 AA violations`, async ({ page }) => {
    await visit(page, path)
    await expectAccessible(page)
  })
}

for (const overlay of OVERLAYS) {
  test(`${overlay.name} has no WCAG 2.2 AA violations when open`, async ({ page }) => {
    await openOverlay(page, overlay)
    await overlay.find(page).evaluate((element) => element.setAttribute('data-under-test', ''))
    await expectAccessible(page, '[data-under-test]')
  })
}

test.describe('the check itself', () => {
  test('still finds a hidden control in an open menu, next to the focus guards', async ({ page }) => {
    const [menu] = OVERLAYS
    if (!menu) throw new Error('nothing to open')
    await openOverlay(page, menu)
    await expect(page.locator(FOCUS_GUARD).first()).toBeAttached()
    await menu.find(page).evaluate((element) => {
      const hidden = document.createElement('div')
      hidden.setAttribute('aria-hidden', 'true')
      hidden.innerHTML = '<button id="planted">Planted</button>'
      element.append(hidden)
    })
    const { violations } = await check(page)
    expect(violations).toEqual([expect.stringMatching(/^aria-hidden-focus: .*planted/)])
  })

  /** Adds lines of text to the page, in a box when it has two styles, and says which are reported, and why. */
  async function faults(page: Page, lines: Record<string, string | [box: string, line: string]>) {
    await page.locator('h1').evaluate((heading, lines) => {
      for (const [text, style] of Object.entries(lines)) {
        const [around, own] = typeof style === 'string' ? ['', style] : style
        const box = document.createElement('div')
        const line = document.createElement('p')
        box.setAttribute('style', `padding: 4px; ${around}`)
        line.setAttribute('style', own)
        line.textContent = text
        box.append(line)
        heading.after(box)
      }
    }, lines)
    const { violations, faint } = await check(page)
    const named = [...violations, ...faint].filter((line) => line.includes('Planted'))
    return Object.fromEntries(
      Object.keys(lines).flatMap((text) => {
        const found = named.find((line) => line.includes(text))
        return found ? [[text, found]] : []
      }),
    )
  }
  const LETTERS = 'width: fit-content; background-clip: text; -webkit-text-fill-color: transparent;'
  const NEON = 'background-image: linear-gradient(135deg, var(--neon-green), var(--neon-cyan));'
  const LARGE = 'font-size: 24px;'

  test('names faint and see-through text on the haze and on a gradient, and no other', async ({ page }) => {
    await visit(page, '/design/frame')
    const found = await faults(page, {
      'Planted faint text': 'color: var(--border)',
      'Planted see-through text': 'opacity: 0.4',
      'Planted text on an unknown gradient': ['background-image: linear-gradient(white, black)', ''],
      'Planted white text on neon': [NEON, ''],
      'Planted black text on neon': [NEON, 'color: var(--primary-foreground)'],
      'Planted quiet text': 'color: var(--muted-foreground)',
    })
    expect(Object.keys(found)).toEqual([
      'Planted faint text',
      'Planted see-through text',
      'Planted text on an unknown gradient',
      'Planted white text on neon',
    ])
  })

  test('names faint placeholders, wherever the field stands', async ({ page }) => {
    await visit(page, '/design/frame')
    await page.addStyleTag({
      content: `input { display: block; padding: 8px; border: 1px solid #777; color: #fff }
        #faint::placeholder, #black::placeholder, #filled::placeholder { color: #333 }
        #black { background: #000 } #pale::placeholder { color: #fff; opacity: 0.4 } #good::placeholder { color: #a3a3a3 }`,
    })
    await page.locator('h1').evaluate((heading) => {
      for (const id of ['faint', 'black', 'pale', 'good', 'filled']) {
        heading.insertAdjacentHTML(
          'afterend',
          `<input id="${id}" aria-label="Planted" placeholder="Sample ${id}">`,
        )
      }
      document.querySelector<HTMLInputElement>('#filled')!.value = 'Sample'
    })
    const found = (await check(page)).faint.join('\n')
    expect(
      ['faint', 'black', 'pale', 'good', 'filled'].filter((id) => found.includes(`Sample ${id}`)),
    ).toEqual(['faint', 'black', 'pale'])
  })

  test('names text in a see-through panel, whose colour cannot be told from the ground', async ({ page }) => {
    await visit(page, '/design/frame')
    const panel = 'opacity: 0.65; background-image: linear-gradient(#777, #767676)'
    expect(Object.keys(await faults(page, { 'Planted panel text': [panel, 'color: #fff'] }))).toEqual([
      'Planted panel text',
    ])
  })

  test('names what lies behind a dialog that lets the focus out', async ({ page }) => {
    await visit(page, '/contact')
    await page.locator('body').evaluate((body) => {
      const behind = body.querySelectorAll('header, main, footer, a[href="#main"]')
      for (const part of behind) {
        part.setAttribute('aria-hidden', 'true')
        part.setAttribute('data-base-ui-inert', '')
      }
      body.insertAdjacentHTML(
        'afterbegin',
        '<div role="dialog" aria-modal="true" aria-label="Planted" data-under-test><button>One</button></div>',
      )
    })
    const { undecided } = await check(page, '[data-under-test]')
    expect(undecided).toContainEqual(expect.stringMatching(/^aria-hidden-focus: header /))
  })

  test('names what axe leaves open besides contrast', async ({ page }) => {
    await visit(page, '/design/frame')
    await page.locator('h1').evaluate((heading) =>
      heading.insertAdjacentHTML(
        'afterend',
        `<p style="background-image: linear-gradient(#111, #222)">Planted text with
          <a href="#planted" style="text-decoration: none; color: var(--brand)">a link</a> in the middle of it.</p>`,
      ),
    )
    expect((await check(page)).undecided).toEqual([expect.stringMatching(/^link-in-text-block: .*#planted/)])
  })

  test('lets gradient letters pass only when large, at full strength, in one of the three and on a dark ground', async ({
    page,
  }) => {
    await visit(page, '/design/frame')
    const audio = 'background-image: linear-gradient(135deg, var(--neon-purple), var(--neon-cyan));'
    const found = await faults(page, {
      'Planted good neon letters': LARGE + NEON + LETTERS,
      'Planted good audio letters': LARGE + audio + LETTERS,
      'Planted bold letters': `font-size: 19px; font-weight: 700; ${NEON}${LETTERS}`,
      'Planted small letters': `font-size: 23px; font-weight: 400; ${NEON}${LETTERS}`,
      'Planted see-through letters': `opacity: 0.9; ${LARGE}${NEON}${LETTERS}`,
      'Planted letters in an unknown gradient': `${LARGE} background-image: linear-gradient(135deg, var(--neon-green), var(--neon-pink)); ${LETTERS}`,
      'Planted letters in a turned gradient': `${LARGE} background-image: linear-gradient(90deg, var(--neon-green), var(--neon-cyan)); ${LETTERS}`,
      'Planted letters on a bright ground': ['background-color: #777', LARGE + NEON + LETTERS],
    })
    expect(found).toEqual({
      'Planted small letters': expect.stringContaining('too small'),
      'Planted see-through letters': expect.stringContaining('opacity of 0.9'),
      'Planted letters in an unknown gradient': expect.stringContaining('letters show linear-gradient'),
      'Planted letters in a turned gradient': expect.stringContaining('letters show linear-gradient'),
      'Planted letters on a bright ground': expect.stringMatching(/instead of 3:1/),
    })
  })

  test('measures the ground that is painted: the haze twice and the halo of the home title', async ({
    page,
  }) => {
    const title = (dark: string) => {
      const lines = (look: string) =>
        `<span style="display:block" class="${look}">Sample</span><span style="display:block">& Name</span>`
      const copy = (look: string, first: string, depth: number) =>
        `<div aria-hidden="true" class="hero-title ${look}" style="position:absolute;inset:0;z-index:${depth}">${lines(first)}</div>`
      return `<main class="haze" style="position:relative;min-height:100vh"><div class="haze" style="padding:60px 30px">
        <div style="position:relative;isolation:isolate">
          ${copy('title-breath', 'gradient-neon gradient-text', -2)}${copy(dark, '', -1)}
          <h1 class="hero-title">${lines('gradient-neon gradient-text')}</h1>
        </div>
        <p style="color:var(--muted-foreground)">Quiet text</p></div></main>`
    }
    const classes = 'haze hero-title title-breath title-shade gradient-neon gradient-text'
    await plant(page, classes, title('title-shade'))
    expect(await check(page)).toEqual({ violations: [], skipped: [], undecided: [], faint: [] })

    // The same halo at full strength, with nothing dark between it and the letters.
    await page.addStyleTag({
      content: `.title-shade { visibility: hidden }
        .title-breath { opacity: 1 !important; filter: drop-shadow(0 0 20px #00ff88) drop-shadow(0 0 20px #00ff88) !important }`,
    })
    expect((await check(page)).faint).toEqual([expect.stringMatching(/^"Sample".*instead of 3:1/)])
  })

  test('has a toast before it for as long as it takes', async ({ page }) => {
    const toast = OVERLAYS.find(({ kind }) => kind === 'toast')
    if (!toast) throw new Error('there is no toast')
    await page.clock.install()
    await openOverlay(page, toast)
    await page.clock.fastForward(60_000)
    await settled(page)
    await expect(toast.find(page)).toBeVisible()
    // Without the pointer on it, it does close by itself.
    await page.mouse.move(0, 0)
    await page.clock.fastForward(60_000)
    await expect(toast.find(page)).toBeHidden()
  })
})

test.describe('what a screen reader announces', () => {
  /** The reference page of single blocks stands in no frame. */
  const FRAMELESS = ['/design']

  for (const { path } of PAGES) {
    test(`${path} has its language, one main heading and its landmarks`, async ({ page }) => {
      await visit(page, path)
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')

      const heading = page.getByRole('heading', { level: 1 })
      await expect(heading).toHaveCount(1)
      await expect(heading).toHaveAccessibleName(/\S/)
      await expect(page.getByRole('main')).toHaveCount(1)
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveCount(1)

      if (FRAMELESS.includes(path)) return
      if (inAdminFrame(path)) {
        const menu = page.getByRole('button', { name: 'Menu', exact: true })
        if (await menu.isVisible()) await menu.click()
        await expect(adminNav(page)).toHaveCount(1)
        return
      }
      await expect(page.getByRole('banner')).toHaveCount(1)
      await expect(page.getByRole('contentinfo')).toHaveCount(1)
      await expect(page.getByRole('navigation', { name: 'Footer' })).toHaveCount(1)
      const button = page.getByRole('banner').getByRole('button', { name: 'Menu' })
      if (await button.isVisible()) await button.click()
      await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1)
    })
  }

  test('every page has a title of its own', async ({ page }) => {
    const titles: string[] = []
    for (const { path } of PAGES) {
      await visit(page, path)
      titles.push(await page.title())
    }
    expect(titles.filter((title) => title.trim() === '')).toEqual([])
    expect([...new Set(titles)]).toEqual(titles)
  })
})
