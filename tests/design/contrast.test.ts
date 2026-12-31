import { globSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { contrast, over, rgb, type Rgb, steps, weakest } from './colour'
import { build, CONTRACT, type Declaration, declarations, GRADIENTS, read, ROOT } from './css'

// 002 T039 (FR-007, FR-011 to FR-013, FR-018, FR-019, SC-007, SC-008): the original look.
// Values come from contracts/design-tokens.md and design-guide.md, ratios are calculated. What a browser
// can show (glows, growing, the haze, forced colours, endless movement) is measured in e2e/look.spec.ts.

const source = declarations(read('app/globals.css'))
const contract = read('specs/002-design-system-and-shell/contracts/design-tokens.md')
const names = [...CONTRACT.keys()]

const root = new Map(
  source
    .filter((d) => d.path.length === 1 && d.path[0] === ':root' && d.property.startsWith('--'))
    .map((d) => [d.property, d.value]),
)

/** The hex a custom property of `:root` ends up as, following `var()` aliases. */
function css(token: string, seen: string[] = []): string {
  const value = root.get(`--${token}`)
  expect(value, `--${token} is not defined on :root`).toBeDefined()
  const alias = /^var\(--([\w-]+)\)$/.exec(value!)
  if (alias && !seen.includes(token)) return css(alias[1]!, [...seen, token])
  expect(value, `--${token} must be a six-digit hex value`).toMatch(/^#[0-9a-f]{6}$/i)
  return value!.toLowerCase()
}
const colour = (token: string) => rgb(css(token))

const BLACK = rgb('#000000')

// Which tokens the rules apply to. Every other token of the table is a colour for small text.
const SURFACES = ['background', 'card', 'muted', 'glow']
// Seen as an edge or an icon: 3:1.
const SHAPES = ['input', 'ring', 'neon-pink']
const NOT_TEXT = [
  ...SURFACES,
  ...SHAPES,
  'popover',
  'secondary',
  'accent',
  'border',
  'primary',
  'primary-foreground',
  'neon-purple',
  'neon-yellow',
]
const textTokens = names.filter((name) => !NOT_TEXT.includes(name))
const onSurfaces = (list: string[]) => list.flatMap((fg) => SURFACES.map((bg) => [fg, bg] as const))

/** The rules of a built utility, by its class name. */
const rulesFor = async (name: string): Promise<Declaration[]> =>
  declarations(await build([name])).filter((d) =>
    d.path.some((p) => new RegExp(`\\.${name}(?![\\w-])`).test(p)),
  )

/** A value with every custom property of `:root` filled in. */
const resolved = (value: string): string =>
  /var\(--(?:color-)?[\w-]+\)/.test(value)
    ? resolved(
        value.replace(/var\(--(?:color-)?([\w-]+)\)/g, (_, name: string) => {
          const found = root.get(`--${name}`)
          if (!found) throw new Error(`--${name} is not defined on :root`)
          return found
        }),
      )
    : value

/** The two ends of the gradient that a class paints. */
async function ends(name: string): Promise<[string, string]> {
  const image = (await rulesFor(name)).find(
    (d) => d.property === 'background-image' && !d.path.some((p) => p.includes('forced-colors')),
  )
  expect(image, `${name} paints no gradient`).toBeDefined()
  const match =
    /^linear-gradient\(\s*135deg,\s*(#[0-9a-f]{6})(?: 0%)?,\s*(#[0-9a-f]{6})(?: 100%)?\s*\)$/i.exec(
      resolved(image!.value),
    )
  expect(match, `${name} is not a plain 135deg gradient of two colours: ${image!.value}`).not.toBeNull()
  return [match![1]!.toLowerCase(), match![2]!.toLowerCase()]
}

/** The haze at the one spot where all three glows would be at full strength; the first lies on top. */
const HAZE = ['neon-purple', 'neon-green', 'neon-cyan']
const hazeOver = (ground: Rgb): Rgb =>
  HAZE.toReversed().reduce<Rgb>((below, name) => over(rgb(CONTRACT.get(name)!), 0.1, below), ground)

describe('the reading of the contract', () => {
  it('finds every row of the table, each with a hex value', () => {
    expect(names.length).toBeGreaterThanOrEqual(32)
    for (const name of [...NOT_TEXT, 'foreground', 'type-rigging', 'info']) expect(names).toContain(name)
    for (const value of CONTRACT.values()) expect(value).toMatch(/^#[0-9a-f]{6}$/i)
  })
})

describe('the check itself', () => {
  it('calculates contrast as WCAG does', () => {
    expect(contrast(BLACK, rgb('#ffffff'))).toBeCloseTo(21, 5)
    expect(contrast(rgb('#777777'), rgb('#ffffff'))).toBeCloseTo(4.48, 2)
  })

  it('catches a gradient that is too dark for black text only in its middle', () => {
    const [from, to] = [rgb('#ff00ff'), rgb('#00a000')]
    expect(weakest([BLACK], [from, to])).toBeGreaterThan(4.5)
    expect(weakest([BLACK], steps(from, to))).toBeLessThan(4.5)
  })

  it('catches quiet text on a haze that is painted twice', () => {
    const quiet = rgb(CONTRACT.get('muted-foreground')!)
    expect(contrast(quiet, hazeOver(BLACK))).toBeGreaterThan(4.5)
    expect(contrast(quiet, hazeOver(hazeOver(BLACK)))).toBeLessThan(4.5)
  })
})

describe('token values in app/globals.css', () => {
  it.each([...CONTRACT])('--%s is %s', (name, value) => {
    expect(css(name)).toBe(value.toLowerCase())
  })

  it.each(['brand-deep', 'primary-from', 'primary-to', 'heading-from', 'heading-to'])(
    'the old --%s is gone',
    (name) => {
      expect(source.filter((d) => d.property === `--${name}` || d.property === `--color-${name}`)).toEqual([])
    },
  )
})

describe('contrast rules', () => {
  it('glow is the brightest the haze can be: its three colours at 10% on one spot of black', () => {
    const peak = hazeOver(BLACK)
    for (const [i, channel] of colour('glow').entries()) {
      expect(channel, `channel ${i} of ${css('glow')}`).toBeGreaterThanOrEqual(peak[i]!)
      expect(channel, `channel ${i} of ${css('glow')}`).toBeLessThan(peak[i]! + 1)
    }
  })

  it('glow is only measured on, never painted', () => {
    expect(source.filter((d) => d.value.includes('var(--glow)') && d.property !== '--color-glow')).toEqual([])
    const users = globSync('{app,components}/**/*.tsx', { cwd: ROOT }).filter((file) =>
      /(?<![\w-])(?:bg|from|via|to|shadow|border|fill)-glow(?![\w-])/.test(read(file)),
    )
    expect(users).toEqual([])
  })

  it.each(onSurfaces(textTokens))('text %s on %s is at least 4.5:1', (fg, bg) => {
    expect(contrast(colour(fg), colour(bg))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(onSurfaces(SHAPES))('%s on %s is at least 3:1', (fg, bg) => {
    expect(contrast(colour(fg), colour(bg))).toBeGreaterThanOrEqual(3)
  })

  // shadcn pairs each surface with its own text colour, which the table does not list.
  it.each(['card', 'popover', 'secondary', 'accent'].map((surface) => ({ surface })))(
    'the own text colour of $surface is readable on it',
    ({ surface }) => {
      expect(contrast(colour(`${surface}-foreground`), colour(surface))).toBeGreaterThanOrEqual(4.5)
    },
  )
})

describe.each(Object.entries(GRADIENTS))('the %s gradient', (name, tokens) => {
  it(`runs from ${tokens.join(' to ')}`, async () => {
    expect(await ends(`gradient-${name}`)).toEqual(tokens.map((token) => CONTRACT.get(token)))
  })

  it('carries black text at 4.5:1 or more on every step', async () => {
    const [from, to] = await ends(`gradient-${name}`)
    expect(css('primary-foreground')).toBe('#000000')
    expect(weakest([BLACK], steps(rgb(from), rgb(to)))).toBeGreaterThanOrEqual(4.5)
  })

  it('is 3:1 or more on every surface, on every step, as the letters of a heading', async () => {
    const [from, to] = await ends(`gradient-${name}`)
    expect(weakest(steps(rgb(from), rgb(to)), SURFACES.map(colour))).toBeGreaterThanOrEqual(3)
  })
})

it('heading-gradient is the neon gradient', async () => {
  expect(await ends('heading-gradient')).toEqual(GRADIENTS.neon.map((token) => CONTRACT.get(token)))
})

describe('green light behind gradient letters (research R16)', () => {
  const [from, to] = GRADIENTS.neon.map((name) => rgb(CONTRACT.get(name)!)) as [Rgb, Rgb]
  const lowest = (strength: number, ground: Rgb) => weakest(steps(from, to), [over(from, strength, ground)])

  it('leaves every step at 3:1 up to 20% strength, on black and on the haze', () => {
    for (const ground of ['background', 'glow'].map(colour)) {
      expect(lowest(0.2, ground)).toBeGreaterThanOrEqual(3)
    }
  })

  // Whether the dark layer between them is enough is measured in e2e/look-utilities.spec.ts.
  it('is too bright at the 70% of the title with nothing between, so the check can fail', () => {
    expect(lowest(0.7, BLACK)).toBeLessThan(3)
    expect(lowest(0.25, rgb(CONTRACT.get('glow')!))).toBeLessThan(3)
  })
})

// Panels may be tinted with classes. axe cannot judge the text on them.
describe('gradients built from classes (FR-013)', () => {
  /** Each quoted run of classes that paints a gradient. */
  const inCode = globSync('{app,components}/**/*.tsx', { cwd: ROOT }).flatMap((file) =>
    [...read(file).matchAll(/(['"`])((?:(?!\1)[^\n])*\bbg-(?:linear|radial|conic)-(?:(?!\1)[^\n])*)\1/g)].map(
      (match) => ({ file, classes: match[2]! }),
    ),
  )

  /** The lowest contrast of the text on such a gradient, on every surface that may lie below it: any of
   * the four, unless it brings its own. */
  function lowest(classes: string): number {
    const all = classes.split(/\s+/)
    const stops = all
      // Not a position (to-60%) or a direction (to-b).
      .filter((name) => /^(from|via|to)-/.test(name) && !/^\w+-(\d+%|[trbl]{1,2})$/.test(name))
      .map((name) => /^\w+-([\w-]+?)(?:\/(\d+))?$/.exec(name))
    expect(stops.length, classes).toBeGreaterThanOrEqual(2)
    const text = all.includes('text-primary-foreground') ? ['primary-foreground'] : textTokens
    return Math.min(
      ...(all.includes('bg-card') || all.includes('bg-popover') ? ['card'] : SURFACES)
        .map(colour)
        .map((surface) => {
          const colours = stops.map((stop) => {
            expect(stop, `a stop that this test cannot read, in ${classes}`).not.toBeNull()
            const [, token = '', strength = '100'] = stop!
            return token === 'transparent' ? surface : over(colour(token), Number(strength) / 100, surface)
          })
          const between = colours.slice(1).flatMap((stop, i) => steps(colours[i]!, stop))
          return weakest(text.map(colour), between)
        }),
    )
  }

  it('finds all of them', () => {
    const all = globSync('{app,components}/**/*.tsx', { cwd: ROOT }).flatMap((file) => [
      ...read(file).matchAll(/\bbg-(?:linear|radial|conic)-|gradient\(/g),
    ])
    expect(inCode).toHaveLength(all.length)
  })

  it('catches a panel that is too bright for quiet text', () => {
    expect(lowest('bg-linear-to-b from-muted to-card')).toBeGreaterThanOrEqual(4.5)
    // The original's tinted panel is readable on a card, but not on the brightest haze.
    expect(lowest('bg-card bg-linear-to-br from-neon-green/10 to-transparent')).toBeGreaterThanOrEqual(4.5)
    expect(lowest('bg-linear-to-br from-neon-green/10 to-transparent')).toBeLessThan(4.5)
  })

  it('all carry their text at 4.5:1 or more', () => {
    const faint = inCode
      .map(({ file, classes }) => ({ file, lowest: lowest(classes) }))
      .filter((gradient) => gradient.lowest < 4.5)
    expect(faint).toEqual([])
  })
})

describe('one dark theme (research R2)', () => {
  it('leaves no light theme behind', () => {
    expect(source.filter((d) => d.path.some((p) => /^\.dark\b/.test(p)))).toEqual([])
    const stray = [...root].filter(
      ([property, value]) =>
        !CONTRACT.has(property.slice(2)) &&
        /^(#|rgba?\(|hsla?\(|oklch\(|oklab\(|lab\(|lch\()/i.test(value) &&
        !/-foreground$/.test(property),
    )
    expect(stray, 'colours outside the contract must be var() aliases of its tokens').toEqual([])
  })

  it('declares a dark colour scheme on the page or in the viewport', () => {
    const inCss = source.some(
      (d) =>
        d.property === 'color-scheme' && /(^|only )dark$/.test(d.value) && /:root|html/.test(d.path.join()),
    )
    const inLayout = /colorScheme:\s*['"](only )?dark['"]/.test(read('app/layout.tsx'))
    expect(inCss || inLayout).toBe(true)
  })

  it('applies the dark: variant always', async () => {
    const rules = declarations(await build(['dark:block'])).filter((d) =>
      d.path.some((p) => p.includes('.dark\\:block')),
    )
    expect(rules.length).toBeGreaterThan(0)
    for (const rule of rules) {
      const conditions = rule.path.join(' ').replaceAll('.dark\\:block', '')
      expect(conditions).not.toMatch(/\.dark\b|prefers-color-scheme/)
    }
  })
})

describe('token classes', () => {
  /** `var(--x)`, directly or through a `--color-x: var(--x)` theme entry. */
  const uses = (value: string, token: string) =>
    value === `var(--${token})` ||
    (value === `var(--color-${token})` &&
      source.some((d) => d.property === `--color-${token}` && d.value === `var(--${token})`))

  it.each(['bg', 'text', 'border'])('%s-<token> exists for every colour of the contract', async (prefix) => {
    const built = declarations(await build(names.map((name) => `${prefix}-${name}`)))
    const missing = names.filter(
      (name) => !built.some((d) => d.path.some((p) => p === `.${prefix}-${name}`) && uses(d.value, name)),
    )
    expect(missing).toEqual([])
  })
})

describe('class names', () => {
  // A colour that was never defined made parts of the old app invisible (design-guide.md section 2).
  const COLOUR_CLASS =
    /(?<![\w/.-])(?:[\w-]+(?:\[[^\]\s]*\])?:)*(?:bg|text|border|from|via|to|ring|shadow|inset-shadow|fill|stroke|outline|decoration|divide|caret|accent)-[a-z][\w-]*(?:\/\d+)?(?![\w[-])/g
  const last = (name: string) => name.slice(name.lastIndexOf(':') + 1)

  /** Those of these classes for which Tailwind builds nothing. */
  async function unknown(classes: string[]) {
    const bare = [...new Set(classes.map(last))]
    const built = declarations(await build(bare)).flatMap((d) => d.path)
    const exists = new Set(built.map((path) => path.replaceAll('\\', '')))
    return bare.filter((name) => ![...exists].some((path) => path.startsWith(`.${name}`)))
  }

  /** The quoted strings of a file, where class names stand. */
  const strings = (code: string) => [...code.matchAll(/(['"`])((?:(?!\1)[\s\S])*?)\1/g)].map((m) => m[2]!)

  it('all name a colour that exists, and the check notices one that does not', async () => {
    expect(await unknown(['bg-card', 'hover:text-brand-deepest'])).toEqual(['text-brand-deepest'])
    const used = globSync('{app,components}/**/*.tsx', { cwd: ROOT })
      .flatMap((file) => strings(read(file).replace(/\b(?:id|htmlFor|name|aria-\w+)="[^"]*"/g, '')))
      // Class lists only: no sentences, imports or data.
      .filter((text) => !/[.,;!?]\s|^[@./]/.test(text))
      .flatMap((text) => text.match(COLOUR_CLASS) ?? [])
    expect(used.length).toBeGreaterThan(50)
    expect(await unknown(used)).toEqual([])
  })

  it('nothing of the stage, the old blue or the old typeface is left', () => {
    const OLD =
      /(?<![\w/-])stage-[a-z]|section-glow|footer-light|title-glow|brand-deep|(?:primary|heading)-(?:from|to)\b|orbitron/i
    const left = globSync('{app,components}/**/*.{ts,tsx,css}', { cwd: ROOT }).filter((file) =>
      OLD.test(read(file)),
    )
    expect(left).toEqual([])
    expect(globSync('app/(site)/stage.tsx', { cwd: ROOT })).toEqual([])
  })
})

describe('shape, size and motion', () => {
  const value = (property: string) => source.find((d) => d.property === property)?.value

  const plain = (text?: string) => text?.replace(/\s+/g, ' ').replace(/\(\s|\s\)/g, (at) => at.trim())

  /** `--name` value, `--name` is `value`: as the contract states corners, shadow, times and curves. */
  const stated = [
    ...contract.matchAll(/`(--(?:radius|shadow|duration|ease)-[\w-]+)` (?:is `([^`]+)`|([\d.]+(?:ms|rem)))/g),
  ].map((match) => [match[1]!, match[2] ?? match[3]!] as const)

  it('finds them in the contract', () => {
    expect(stated).toHaveLength(11)
  })

  it.each(stated)('%s is %s', (property, expected) => {
    expect(plain(value(property))).toBe(plain(expected))
  })

  const sizes = [...contract.matchAll(/`text-(\dxl)`\s*\|\s*`(clamp\([^`]+\))`/g)].map(
    (match) => [match[1]!, match[2]!] as const,
  )

  it('finds the four heading sizes in the contract', () => {
    expect(sizes.map(([name]) => name)).toEqual(['6xl', '5xl', '4xl', '2xl'])
  })

  it.each(sizes)('text-%s is %s, and grows to no more than 2.5 times its smallest', (name, expected) => {
    expect(plain(value(`--text-${name}`))).toBe(expected)
    const [least, most] = [...expected.matchAll(/(?<=\(|, )([\d.]+)rem(?=,|\))/g)].map((m) => Number(m[1]))
    expect(most! / least!).toBeLessThanOrEqual(2.5)
  })

  it('never changes the root text size', () => {
    const rootSize = source.filter(
      (d) => d.property === 'font-size' && /(^|[\s,])(html|:root)\b/.test(d.path.at(-1)!),
    )
    expect(rootSize).toEqual([])
  })

  it('keeps jump targets clear of the header', () => {
    const padding = source.find(
      (d) => d.property === 'scroll-padding-top' && /html|:root/.test(d.path.join(' ')),
    )
    expect(padding?.value).toBeDefined()
    expect(padding!.value).not.toMatch(/^0[a-z%]*$/)
  })
})

describe('utilities', () => {
  it.each([
    'haze',
    'gradient-text',
    'card-glow',
    'tile-glow',
    'hero-title',
    'title-breath',
    'tint-panel',
    'arrive',
    'reveal',
    'still-sparkles',
    'cue',
    'divider-glow',
    'header-surface',
  ])('%s exists', async (name) => {
    expect((await rulesFor(name)).length).toBeGreaterThan(0)
  })
})

describe('what may move (contracts/design-tokens.md)', () => {
  const MOVES = /^(opacity|transform|translate|scale|rotate)$/
  const FADES = /^(color|background-color|border-color|outline-color|fill|stroke|text-decoration-color)$/

  /** Properties animated by these rules that repaint in every frame. */
  const costly = (rules: Declaration[]) => [
    ...rules
      .filter((d) => d.path.some((p) => p.startsWith('@keyframes')))
      // The header turns solid in a single step.
      .filter((d) => !d.path.includes('@keyframes header-solid'))
      .map((d) => d.property)
      .filter((property) => !MOVES.test(property)),
    ...rules
      .filter((d) => /^transition(-property)?$/.test(d.property))
      .flatMap((d) => d.value.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '').split(','))
      .map((part) => part.trim().split(/\s+/)[0]!)
      .filter((property) => property !== 'none' && !MOVES.test(property) && !FADES.test(property)),
  ]

  it('no shadow or filter is animated by any glow, and the check notices one that is', async () => {
    expect(
      costly(
        declarations('a { transition: opacity 1s, box-shadow 1s } @keyframes x { to { filter: none } }'),
      ),
    ).toEqual(['filter', 'box-shadow'])
    for (const name of ['card-glow', 'tile-glow', 'title-breath']) {
      const rules = await rulesFor(name)
      expect(
        rules.some((d) => /^(transition|animation)/.test(d.property)),
        `${name} moves`,
      ).toBe(true)
    }
    expect(costly(source)).toEqual([])
  })

  it('every endless animation waits for data-effects="playing"', () => {
    const endless = source.filter((d) => /^animation/.test(d.property) && /\binfinite\b/.test(d.value))
    expect(endless.length, 'the title breathes and the cue moves').toBeGreaterThan(0)
    const always = endless.filter((d) => !/\[data-effects=['"]?playing['"]?\]/.test(d.path.join(' ')))
    expect(always).toEqual([])
  })
})

describe('motion (research R9)', () => {
  it('nothing follows the scroll position except the header: that would play backwards', () => {
    const linked = source.filter(
      (d) => d.property === 'animation-timeline' && !d.path.includes('@utility header-surface'),
    )
    expect(linked).toEqual([])
  })

  // Unlayered or !important, or the utilities would win over it in the cascade.
  const reduced = source.filter(
    (d) =>
      d.path.some((p) => /^@media.*prefers-reduced-motion:\s*reduce/.test(p)) &&
      (d.value.endsWith('!important') || !d.path.some((p) => p.startsWith('@layer'))),
  )
  const onEverything = (pseudo: string) =>
    reduced.filter((d) =>
      d.path
        .at(-1)!
        .split(',')
        .map((selector) => selector.trim())
        .includes(pseudo),
    )
  const bare = (value: string) => value.replace(/\s*!important$/, '')
  const instant = (value: string) => /^(0|0?\.0*1m?s|0m?s|1ms)$/.test(bare(value))

  it.each(['*', '::before', '::after'])('reduced motion stops everything on %s', (selector) => {
    const rules = onEverything(selector)
    const get = (property: string) => bare(rules.find((d) => d.property === property)?.value ?? '')
    const off = (kind: 'animation' | 'transition') =>
      get(kind) === 'none' ||
      (kind === 'animation' && get('animation-name') === 'none') ||
      (kind === 'transition' && get('transition-property') === 'none') ||
      (instant(get(`${kind}-duration`)) &&
        (kind === 'transition' || get('animation-iteration-count') === '1'))

    expect(off('animation'), 'animations').toBe(true)
    expect(off('transition'), 'transitions').toBe(true)
  })

  it('reduced motion switches off smooth scrolling', () => {
    const scroll = reduced.find((d) => d.property === 'scroll-behavior')
    expect(bare(scroll?.value ?? '')).toBe('auto')
  })

  it('has a forced-colours block', () => {
    expect(source.some((d) => d.path.some((p) => /^@media.*forced-colors:\s*active/.test(p)))).toBe(true)
  })
})
