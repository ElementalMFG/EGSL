import { expect, test, type Locator, type Page } from '@playwright/test'
import { contrast, hue, type Rgb, rgb, steps, weakest } from '../tests/design/colour'
import { build, CONTRACT, GRADIENTS } from '../tests/design/css'
import { brightest, coloursAt, plant } from './support/pixels'

// What each utility of contracts/design-tokens.md shows, on a page of our own, because most are used only
// by later tasks (T039, T040). Measured in the painted picture or in the running animation. The pages
// themselves are in look.spec.ts, the values and calculated contrasts in tests/design/contrast.test.ts.

const token = (name: string): Rgb => rgb(CONTRACT.get(name)!)
const HAZE_PEAK = CONTRACT.get('glow')!
const reduced = { contextOptions: { reducedMotion: 'reduce' } } as const

/** The current progress of everything that moves by itself. */
const animationsOf = (place: Locator) =>
  place.evaluate((element) =>
    element.getAnimations({ subtree: true }).map((one) => {
      const effect = one.effect as KeyframeEffect
      const { duration, iterations, direction, delay } = effect.getTiming()
      const properties = effect
        .getKeyframes()
        .flatMap((frame) => Object.keys(frame))
        .filter((key) => !['offset', 'computedOffset', 'easing', 'composite'].includes(key))
      return {
        running: one.playState === 'running',
        endless: iterations === Infinity,
        // Out and back again, however it is written.
        cycle: Number(duration) * (direction?.startsWith('alternate') ? 2 : 1),
        delay,
        properties: [...new Set(properties)],
      }
    }),
  )

const play = (page: Page, state: 'playing' | null) =>
  page.evaluate((value) => {
    if (value) document.documentElement.dataset.effects = value
    else delete document.documentElement.dataset.effects
  }, state)

test.describe('cards and tiles', () => {
  const GROWS = [
    { name: 'card-glow', by: 1.02 },
    { name: 'tile-glow', by: 1.05 },
  ]
  const show = (page: Page, name: string, style = '') =>
    plant(
      page,
      `${name} gradient-neon`,
      `<button id="before">Before</button>
       <div id="sample" tabindex="0" class="${name}"
         style="width:300px;height:200px;margin:100px;outline:none;${style}"></div>`,
    )
  const sample = (page: Page) => page.locator('#sample')
  const widthOf = (page: Page) => sample(page).evaluate((element) => element.getBoundingClientRect().width)

  /** The colour this many pixels outside the left edge, halfway down. */
  async function outside(page: Page, distance: number): Promise<Rgb> {
    const box = await sample(page).evaluate((element) => {
      const { left, top, height } = element.getBoundingClientRect()
      return { left, middle: top + height / 2 }
    })
    const [found] = await coloursAt(page, await page.screenshot({ scale: 'css' }), [
      [box.left - distance, box.middle],
    ])
    return found!
  }

  const WAYS = [
    { way: 'pointed at', light: (page: Page) => sample(page).hover() },
    {
      way: 'focused with the keyboard',
      light: async (page: Page) => {
        await page.locator('#before').focus()
        await page.keyboard.press('Tab')
        await expect(sample(page)).toBeFocused()
      },
    },
  ]

  for (const { name, by } of GROWS) {
    for (const { way, light } of WAYS) {
      test(`${name} grows to ${by} and glows when ${way}`, async ({ page, isMobile }) => {
        test.skip(isMobile && way === 'pointed at', 'a phone has no hover')
        await show(page, name)
        expect(Math.max(...(await outside(page, 6)))).toBeLessThanOrEqual(12)
        expect(await widthOf(page)).toBeCloseTo(300, 1)
        await light(page)
        await expect.poll(() => widthOf(page)).toBeCloseTo(300 * by, 0)
        // `0 0 20px` in the full colour is still a quarter as strong 6 pixels out, and gone after 24.
        await expect.poll(async () => (await outside(page, 6))[1]).toBeGreaterThan(50)
        expect(Math.max(...(await outside(page, 25)))).toBeLessThanOrEqual(12)
      })
    }

    for (const edge of ['neon-green', 'neon-purple', 'neon-orange', 'neon-pink']) {
      test(`${name} glows in its --edge, ${edge}`, async ({ page }) => {
        await show(page, name, `--edge:var(--${edge})`)
        await WAYS[1]!.light(page)
        await expect.poll(async () => hue(await outside(page, 3)) ?? -100).toBeGreaterThan(-100)
        await page.waitForTimeout(350)
        const shown = hue(await outside(page, 3))!
        expect(Math.abs(shown - hue(token(edge))!), `hue ${shown}`).toBeLessThan(12)
      })
    }

    test.describe(() => {
      test.use(reduced)
      test(`${name} glows but does not grow under reduced motion`, async ({ page }) => {
        await show(page, name)
        await WAYS[1]!.light(page)
        await expect.poll(async () => (await outside(page, 6))[1]).toBeGreaterThan(50)
        expect(await widthOf(page)).toBeCloseTo(300, 1)
      })
    })
  }

  test('--grow lets a home card grow to 1.05', async ({ page }) => {
    await show(page, 'card-glow', '--grow:1.05')
    await WAYS[1]!.light(page)
    await expect.poll(() => widthOf(page)).toBeCloseTo(315, 0)
  })

  test('card-glow has an edge of 2 pixels at 30%, and 60% when lit', async ({ page }) => {
    await show(page, 'card-glow')
    const edge = () =>
      sample(page).evaluate((element) => {
        const { borderLeftWidth, borderLeftColor } = getComputedStyle(element)
        const canvas = new OffscreenCanvas(1, 1).getContext('2d')
        if (!canvas) throw new Error('no canvas')
        canvas.fillStyle = borderLeftColor
        canvas.fillRect(0, 0, 1, 1)
        const [r = 0, g = 0, b = 0, alpha = 0] = canvas.getImageData(0, 0, 1, 1).data
        return {
          width: borderLeftWidth,
          strength: Math.round((alpha / 255) * 20) / 20,
          green: g > r && g > b,
        }
      })
    expect(await edge()).toEqual({ width: '2px', strength: 0.3, green: true })
    await WAYS[1]!.light(page)
    await expect.poll(edge).toEqual({ width: '2px', strength: 0.6, green: true })
  })

  test('the light stays outside a lit card: quiet text on it keeps 4.5:1, on the brightest haze too', async ({
    page,
  }) => {
    const inside = async () => {
      const box = (await sample(page).boundingBox())!
      // Within the edge.
      const clip = { x: box.x + 6, y: box.y + 6, width: box.width - 12, height: box.height - 12 }
      return brightest(page, await page.screenshot({ scale: 'css', clip }))
    }
    await show(page, 'card-glow')
    await page.addStyleTag({ content: `body { background: ${HAZE_PEAK} !important }` })
    await WAYS[1]!.light(page)
    await expect.poll(async () => (await outside(page, 6))[1]).toBeGreaterThan(90)
    expect(contrast(token('muted-foreground'), await inside())).toBeGreaterThanOrEqual(4.5)
    // The check itself: light that shines through the card is found.
    await page.addStyleTag({ content: '#sample { box-shadow: inset 0 0 60px #00ff88 !important }' })
    await page.waitForTimeout(350)
    expect(contrast(token('muted-foreground'), await inside())).toBeLessThan(4.5)
  })
})

test('tint-panel is a card with a trace of its --edge, and carries quiet text', async ({ page }) => {
  await plant(
    page,
    'tint-panel',
    '<div id="sample" class="tint-panel" style="width:400px;height:300px;--edge:var(--neon-orange)"></div>',
  )
  const box = (await page.locator('#sample').boundingBox())!
  const picture = await page.screenshot({ scale: 'css' })
  const [corner, end] = await coloursAt(page, picture, [
    [box.x + 5, box.y + 5],
    [box.x + box.width - 5, box.y + box.height - 5],
  ])
  expect(
    Math.abs(hue(corner!.map((channel) => channel * 3) as unknown as Rgb)! - hue(token('neon-orange'))!),
  ).toBeLessThan(15)
  for (const [i, channel] of end!.entries())
    expect(Math.abs(channel - token('card')[i]!)).toBeLessThanOrEqual(3)
  for (const text of ['muted-foreground', 'type-lighting']) {
    expect(contrast(token(text), corner!)).toBeGreaterThanOrEqual(4.5)
  }
})

test.describe('gradients', () => {
  for (const [name, [from, to]] of Object.entries(GRADIENTS)) {
    test(`gradient-${name} carries black text on every pixel`, async ({ page }) => {
      await plant(
        page,
        `gradient-${name}`,
        `<div id="sample" class="gradient-${name}" style="width:200px;height:200px"></div>`,
      )
      const box = (await page.locator('#sample').boundingBox())!
      const along = Array.from({ length: 49 }, (_, i): [number, number] => [
        box.x + 2 + i * 4,
        box.y + 2 + i * 4,
      ])
      const shown = await coloursAt(page, await page.screenshot({ scale: 'css' }), along)
      expect(weakest([token('primary-foreground')], shown)).toBeGreaterThanOrEqual(4.5)
      for (const [colour, end] of [
        [shown[0]!, from],
        [shown.at(-1)!, to],
      ] as const) {
        expect(contrast(colour, token(end)), `${colour} is not ${end}`).toBeLessThan(1.1)
        expect(Math.abs(hue(colour)! - hue(token(end))!), `${colour} is not ${end}`).toBeLessThan(8)
      }
    })
  }
})

/** The dark layer between halo and letters: a soft shade, an outline, or none if the halo needs none. */
async function separation(): Promise<string> {
  for (const name of ['title-shade', 'title-gap']) {
    if ((await build([name])).includes(`.${name}`)) return name
  }
  return ''
}

test.describe('the home title and its halo (research R16)', () => {
  const lines = (classes: string) =>
    `<span class="block ${classes}">Sample</span><span class="block">& Name</span>`
  const title = (dark: string) => `
    <div style="position:relative;isolation:isolate;margin:60px 30px;text-align:center">
      <div id="breath" aria-hidden="true" class="hero-title title-breath" style="position:absolute;inset:0;z-index:-2">${lines('gradient-neon gradient-text')}</div>
      <div id="dark" aria-hidden="true" class="hero-title ${dark}" style="position:absolute;inset:0;z-index:-1">${lines('')}</div>
      <h1 id="title" class="hero-title">${lines('gradient-neon gradient-text')}</h1>
    </div>`
  const show = async (page: Page) => {
    const dark = await separation()
    await plant(page, `hero-title title-breath ${dark} gradient-neon gradient-text block`, title(dark))
  }

  for (const [width, height, size] of [
    [1440, 900, 112],
    [1366, 768, 96],
    [390, 844, 48],
  ] as const) {
    test(`is ${size} pixels high at ${width} by ${height}, in capitals and at weight 900`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await show(page)
      const style = await page.locator('#title').evaluate((element) => {
        const { fontSize, fontWeight, textTransform, lineHeight } = getComputedStyle(element)
        return {
          size: Math.round(Number.parseFloat(fontSize)),
          line: Math.round(Number.parseFloat(lineHeight)),
          fontWeight,
          textTransform,
        }
      })
      expect(style).toEqual({ size, line: size, fontWeight: '900', textTransform: 'uppercase' })
    })
  }

  /** The brightest colour that touches a letter, with the glow at its strongest. */
  async function besideLetters(page: Page, ground: string) {
    const area = (await page.locator('#title').boundingBox())!
    const clip = { x: 0, y: area.y - 20, width: page.viewportSize()!.width, height: area.height + 40 }
    const plain = await page.addStyleTag({
      content: `body { background: #000 !important }
        #breath, #dark { visibility: hidden !important }
        #title, #title * { background: none !important; -webkit-text-fill-color: #fff !important }`,
    })
    const letters = await page.screenshot({ scale: 'css', clip })
    await plain.evaluate((element: HTMLStyleElement) => element.remove())
    await page.addStyleTag({
      content: `body { background: ${ground} !important } #breath { animation: none !important; opacity: 1 !important }`,
    })
    return brightest(page, await page.screenshot({ scale: 'css', clip }), letters)
  }

  for (const [where, ground] of [
    ['black', '#000000'],
    ['the brightest haze', HAZE_PEAK],
  ] as const) {
    for (const width of [1440, 390]) {
      test(`every letter keeps 3:1 against the light beside it, on ${where} at ${width}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 })
        await show(page)
        const beside = await besideLetters(page, ground)
        const letters = steps(token('neon-green'), token('neon-cyan'))
        expect(weakest(letters, [beside]), `beside a letter: ${beside}`).toBeGreaterThanOrEqual(3)
        // The check itself: a strong halo right behind the letters is found.
        await page.addStyleTag({
          content: `#dark { display: none !important }
            #breath { filter: drop-shadow(0 0 20px #00ff88) drop-shadow(0 0 20px #00ff88) !important }`,
        })
        const bare = await besideLetters(page, ground)
        expect(weakest(letters, [bare]), `with a planted halo: ${bare}`).toBeLessThan(3)
      })
    }
  }

  test('the halo is seen, and only it moves', async ({ page }) => {
    await show(page)
    await play(page, 'playing')
    expect(await animationsOf(page.locator('#breath'))).toHaveLength(1)
    await expect(page.locator('#breath')).not.toHaveCSS('filter', 'none')
    for (const still of ['#dark', '#title']) {
      expect(await animationsOf(page.locator(still))).toEqual([])
      await expect(page.locator(still)).toHaveCSS('opacity', '1')
    }
  })
})

test.describe('endless movement', () => {
  const show = (page: Page) =>
    plant(
      page,
      'title-breath cue',
      '<p id="breath" class="title-breath">Sample</p><p id="cue" class="cue">Sample</p>',
    )

  test('stands still until the page is playing, and again after', async ({ page }) => {
    await show(page)
    const everything = page.locator('body')
    const breath = () => page.locator('#breath').evaluate((element) => getComputedStyle(element).opacity)
    expect(await animationsOf(everything)).toEqual([])
    expect(await breath()).toBe('0.7')
    await play(page, 'playing')
    const moving = await animationsOf(everything)
    expect(moving).toHaveLength(2)
    expect(moving.every(({ running, endless }) => running && endless)).toBe(true)
    await play(page, null)
    expect((await animationsOf(everything)).filter(({ running }) => running)).toEqual([])
    expect(await breath()).toBe('0.7')
  })

  test('the title breathes by opacity, from 0.4 to 1 in 4 seconds and back', async ({ page }) => {
    await show(page)
    await play(page, 'playing')
    const breath = page.locator('#breath')
    expect(await animationsOf(breath)).toEqual([
      expect.objectContaining({ cycle: 8000, properties: ['opacity'] }),
    ])
    const strengths = await breath.evaluate((element) => {
      const [one] = element.getAnimations()
      one!.pause()
      return [0, 2000, 6000].map((time) => {
        one!.currentTime = time
        return Number(getComputedStyle(element).opacity)
      })
    })
    // It starts at the strength it has while it stands still, so nothing jumps.
    expect(strengths[0]).toBeCloseTo(0.7, 2)
    expect(strengths[1]).toBeCloseTo(1, 2)
    expect(strengths[2]).toBeCloseTo(0.4, 2)
  })

  test('the cue goes 10 pixels down and back in 1.5 seconds', async ({ page }) => {
    await show(page)
    await play(page, 'playing')
    const cue = page.locator('#cue')
    expect((await animationsOf(cue)).map(({ cycle }) => cycle)).toEqual([1500])
    const tops = await cue.evaluate((element) => {
      const [one] = element.getAnimations()
      one!.pause()
      return [0, 750, 1500].map((time) => {
        one!.currentTime = time
        return element.getBoundingClientRect().top
      })
    })
    expect(tops[1]! - tops[0]!).toBeCloseTo(10, 0)
    expect(tops[2]!).toBeCloseTo(tops[0]!, 0)
  })

  test.describe('under reduced motion', () => {
    test.use(reduced)
    test('nothing starts, even when the page is playing', async ({ page }) => {
      await show(page)
      await expect(page.locator('#breath')).toHaveCSS('opacity', '0.7')
      await play(page, 'playing')
      expect(await animationsOf(page.locator('body'))).toEqual([])
    })
  })
})

test.describe('lists that rise (data-reveal)', () => {
  const show = (page: Page) =>
    plant(
      page,
      'reveal',
      `<ul id="list" class="reveal">${[0, 1, 2, 9].map((i) => `<li style="--i:${i}">Item</li>`).join('')}</ul>`,
    )
  const set = (page: Page, value: string) =>
    page.locator('#list').evaluate((list, mark) => list.setAttribute('data-reveal', mark), value)
  const items = (page: Page) =>
    page.locator('#list li').evaluateAll((all) =>
      all.map((item) => ({
        opacity: Number(getComputedStyle(item).opacity),
        top: Math.round(item.getBoundingClientRect().top),
      })),
    )

  test('are hidden only while they wait, and then rise one after the other', async ({ page }) => {
    await show(page)
    const rest = await items(page)
    expect(rest.map(({ opacity }) => opacity)).toEqual([1, 1, 1, 1])
    await set(page, 'waiting')
    await expect.poll(() => items(page)).toEqual(rest.map(({ top }) => ({ opacity: 0, top: top + 24 })))
    await set(page, 'shown')
    const moves = await animationsOf(page.locator('#list'))
    expect(moves.length).toBeGreaterThan(0)
    expect(new Set(moves.map(({ cycle }) => cycle))).toEqual(new Set([500]))
    expect([...new Set(moves.map(({ delay }) => delay))].toSorted((a, b) => a! - b!)).toEqual([
      0, 80, 160, 400,
    ])
    await expect.poll(() => items(page)).toEqual(rest)
  })

  test('are never hidden in print', async ({ page }) => {
    await show(page)
    await set(page, 'waiting')
    await expect.poll(async () => (await items(page))[0]!.opacity).toBe(0)
    await page.emulateMedia({ media: 'print' })
    await expect.poll(async () => (await items(page)).map(({ opacity }) => opacity)).toEqual([1, 1, 1, 1])
  })
})

test('parts of the hero arrive after their --delay, within a second', async ({ page }) => {
  await plant(page, 'arrive', '<p id="sample" class="arrive" style="--delay:400ms">Sample</p>')
  const seen = await page.locator('#sample').evaluate((element) => {
    const [one] = element.getAnimations()
    if (!one) return null
    one.pause()
    const at = (time: number) => {
      one.currentTime = time
      return { opacity: Number(getComputedStyle(element).opacity), top: element.getBoundingClientRect().top }
    }
    const [start, end] = [at(399), at(1000)]
    return { from: start.opacity, to: end.opacity, rises: Math.round(start.top - end.top) }
  })
  expect(seen).toEqual({ from: 0, to: 1, rises: 20 })
})

test('divider-glow is a line of 1 pixel in green at 20%', async ({ page }) => {
  await plant(page, 'divider-glow', '<div id="sample" class="divider-glow"></div>')
  const box = (await page.locator('#sample').boundingBox())!
  expect(box.height).toBe(1)
  const [middle] = await coloursAt(page, await page.screenshot({ scale: 'css' }), [
    [box.x + box.width / 2, box.y],
  ])
  for (const [i, channel] of token('neon-green').entries()) {
    expect(Math.abs(middle![i]! - channel * 0.2), `${middle}`).toBeLessThanOrEqual(3)
  }
})

test('still-sparkles shows green dots that do not move', async ({ page }) => {
  await plant(
    page,
    'still-sparkles',
    '<div style="position:relative;width:600px;height:400px"><div id="sample" class="still-sparkles" style="position:absolute;inset:0"></div></div>',
  )
  const dot = await brightest(page, await page.screenshot({ scale: 'css' }))
  expect(Math.abs((hue(dot) ?? -100) - hue(token('neon-green'))!), `${dot}`).toBeLessThan(10)
  await play(page, 'playing')
  expect(await animationsOf(page.locator('body'))).toEqual([])
})

test('in forced colours no gradient, haze or glow is left, and every letter can be read', async ({
  page,
}) => {
  const CLASSES = [
    'haze',
    'heading-gradient',
    'gradient-neon gradient-text',
    'gradient-audio',
    'card-glow',
    'tile-glow',
    'tint-panel',
    'title-breath',
    'still-sparkles',
    ...[await separation()].filter(Boolean),
  ]
  await plant(
    page,
    CLASSES.join(' '),
    CLASSES.map((name, i) => `<div id="s${i}" class="${name}" tabindex="0">Sample</div>`).join(''),
  )
  /** What each sample paints with effects of its own, and letters that show nothing by themselves. */
  const effects = () =>
    page.locator('[id^="s"]').evaluateAll((all) =>
      all.map((element) => {
        const found = new Set<string>()
        for (const part of ['', '::before', '::after']) {
          const style = getComputedStyle(element, part || undefined)
          if (style.display === 'none' || (part && style.content === 'none')) continue
          if (style.backgroundImage !== 'none') found.add('gradient')
          if (style.boxShadow !== 'none') found.add('shadow')
          if (style.filter !== 'none') found.add('filter')
          if (style.textShadow !== 'none') found.add('text shadow')
          if (!part && Number.parseFloat(style.webkitTextStrokeWidth) > 0) found.add('outline')
          if (!part && /^rgba\(.*, 0\)$|^transparent$/.test(style.webkitTextFillColor))
            found.add('clear letters')
        }
        return [...found]
      }),
    )
  const normal = await effects()
  expect(
    CLASSES.filter((_, i) => normal[i]!.length === 0),
    'without any effect in normal colours',
  ).toEqual([])
  await page.emulateMedia({ forcedColors: 'active' })
  const forced = await effects()
  expect(Object.fromEntries(CLASSES.map((name, i) => [name, forced[i]!]))).toEqual(
    Object.fromEntries(CLASSES.map((name) => [name, []])),
  )
})
