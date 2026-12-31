import { globSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { build, type Declaration, declarations, read, ROOT } from './css'

// 002 T004 (FR-007, FR-011 to FR-013, FR-018, FR-019, SC-007, SC-008): the named set.
// The contract is the source of truth: values are parsed from it, ratios are calculated.

const contract = read('specs/002-design-system-and-shell/contracts/design-tokens.md')
const source = declarations(read('app/globals.css'))

const ticked = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].map((match) => match[1]!)

/** token -> hex, from the contract's table. */
const tokens = new Map<string, string>(
  contract
    .split('\n')
    .filter((line) => /^\|\s*`/.test(line))
    .flatMap((line) => {
      const [, names = '', values = ''] = line.split('|')
      const hexes = ticked(values)
      return ticked(names).map((name, i): [string, string] => [name, hexes[hexes.length === 1 ? 0 : i]!])
    }),
)
const names = [...tokens.keys()]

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

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function ratio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light! + 0.05) / (dark! + 0.05)
}

// Which tokens the rules apply to. Every other token of the table is a text colour.
const SURFACES = ['background', 'card', 'muted', 'glow']
const CONTROLS = ['input', 'ring']
const NOT_TEXT = [
  ...SURFACES,
  ...CONTROLS,
  'popover',
  'secondary',
  'accent',
  'border',
  'brand-deep',
  'primary',
  'primary-from',
  'primary-to',
  'primary-foreground',
]
const textTokens = names.filter((name) => !NOT_TEXT.includes(name))

const onSurfaces = (list: string[]) => list.flatMap((fg) => SURFACES.map((bg) => [fg, bg] as const))

describe('the reading of the contract', () => {
  it('finds every row of the table, each with a hex value', () => {
    expect(names.length).toBeGreaterThanOrEqual(29)
    for (const name of [...NOT_TEXT, 'foreground', 'type-effects', 'info']) expect(names).toContain(name)
    for (const value of tokens.values()) expect(value).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it('calculates contrast as WCAG does', () => {
    expect(ratio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(ratio('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })
})

describe('token values in app/globals.css', () => {
  it.each([...tokens])('--%s is %s', (name, value) => {
    expect(css(name)).toBe(value.toLowerCase())
  })
})

describe('contrast rules', () => {
  it.each(onSurfaces(textTokens))('text %s on %s is at least 4.5:1', (fg, bg) => {
    expect(ratio(css(fg), css(bg))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(onSurfaces(CONTROLS))('control colour %s on %s is at least 3:1', (fg, bg) => {
    expect(ratio(css(fg), css(bg))).toBeGreaterThanOrEqual(3)
  })

  it.each(['primary', 'primary-from', 'primary-to'])('primary-foreground on %s is at least 4.5:1', (bg) => {
    expect(ratio(css('primary-foreground'), css(bg))).toBeGreaterThanOrEqual(4.5)
  })

  // shadcn pairs each surface with its own text colour, which the table does not list.
  it.each(['card', 'popover', 'secondary', 'accent'].map((surface) => ({ surface })))(
    'the own text colour of $surface is readable on it',
    ({ surface }) => {
      expect(ratio(css(`${surface}-foreground`), css(surface))).toBeGreaterThanOrEqual(4.5)
    },
  )
})

describe('one dark theme (research R2)', () => {
  it('leaves no light theme behind', () => {
    expect(source.filter((d) => d.path.some((p) => /^\.dark\b/.test(p)))).toEqual([])
    const stray = [...root].filter(
      ([property, value]) =>
        !tokens.has(property.slice(2)) &&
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

  it('gives headings and body text different typefaces', () => {
    const theme = (property: string) =>
      source.find((d) => d.property === property && d.path[0]!.startsWith('@theme'))?.value
    expect(theme('--font-sans')).toBeDefined()
    expect(theme('--font-heading')).toBeDefined()
    expect(theme('--font-heading')).not.toBe('var(--font-sans)')
    expect(theme('--font-heading')).not.toBe(theme('--font-sans'))
  })
})

describe('shape, size and motion', () => {
  const stated = [...contract.matchAll(/`(--[\w-]+)` ([\d.]+(?:ms|rem))/g)].map(
    (match) => [match[1]!, match[2]!] as const,
  )
  const value = (property: string) => source.find((d) => d.property === property)?.value

  it('finds the radius and the three durations in the contract', () => {
    expect(stated.map(([property]) => property)).toEqual(
      expect.arrayContaining(['--radius', '--duration-fast', '--duration-base', '--duration-reveal']),
    )
  })

  it.each(stated)('%s is %s', (property, expected) => {
    expect(value(property)).toBe(expected)
  })

  it('defines --ease-out', () => {
    expect(value('--ease-out')).toBeDefined()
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
  const UTILITIES = ['section-glow', 'heading-gradient', 'card-glow', 'reveal']
  const rulesFor = async (name: string): Promise<Declaration[]> =>
    declarations(await build([name])).filter((d) =>
      d.path.some((p) => new RegExp(`\\.${name}(?![\\w-])`).test(p)),
    )
  const colourVars = (rules: Declaration[]) => [
    ...new Set(
      rules
        .filter((d) => !d.path.some((p) => p.includes('forced-colors')))
        .flatMap((d) => [...d.value.matchAll(/var\(--(?:color-)?([\w-]+)/g)].map((match) => match[1]!))
        .filter((name) => tokens.has(name)),
    ),
  ]

  it.each(UTILITIES)('%s exists', async (name) => {
    expect((await rulesFor(name)).length).toBeGreaterThan(0)
  })

  it('section-glow is never brighter than the glow the text was measured on', async () => {
    const used = colourVars(await rulesFor('section-glow'))
    expect(used).toContain('glow')
    for (const name of used) expect(luminance(css(name)), name).toBeLessThanOrEqual(luminance(css('glow')))
  })

  it('every stop of heading-gradient is readable on every surface (SC-008)', async () => {
    const stops = colourVars(await rulesFor('heading-gradient'))
    expect(stops.length).toBeGreaterThanOrEqual(2)
    for (const [fg, bg] of onSurfaces(stops)) {
      expect(ratio(css(fg), css(bg)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it.each(['section-glow', 'heading-gradient', 'card-glow'])(
    '%s has a fallback in forced-colours mode',
    async (name) => {
      const forced = (await rulesFor(name)).filter((d) =>
        d.path.some((p) => /@media[^{]*forced-colors:\s*active/.test(p)),
      )
      expect(forced.length).toBeGreaterThan(0)
      if (name === 'heading-gradient') {
        expect(forced.map((d) => d.value).join(' ')).toMatch(/CanvasText|LinkText|currentColor|revert|unset/i)
      }
    },
  )
})

// axe cannot judge text on a gradient. e2e/accessibility.spec.ts accepts that only for the gradients
// calculated here and above, and compares the shown text colour with the brightest point stated here.
describe('the weakest point of every gradient behind text (FR-013)', () => {
  /** Each quoted run of classes in the product that paints a gradient, with its colour stops. */
  const gradients = globSync('{app,components}/**/*.tsx', { cwd: ROOT }).flatMap((file) =>
    [...read(file).matchAll(/(['"`])((?:(?!\1)[^\n])*\bbg-(?:linear|radial|conic)-(?:(?!\1)[^\n])*)\1/g)].map(
      (match) => {
        const classes = match[2]!.split(/\s+/)
        return {
          file,
          classes,
          stops: classes
            // Not a position (to-60%) or a direction (to-b).
            .filter((name) => /^(from|via|to)-/.test(name) && !/^\w+-(\d+%|[trbl]{1,2})$/.test(name))
            .map((name) => name.replace(/^\w+-/, '')),
        }
      },
    ),
  )

  it('finds the gradients that are built from classes', () => {
    expect(gradients.length).toBeGreaterThan(5)
    // None is written in a way that the search above misses.
    const all = globSync('{app,components}/**/*.tsx', { cwd: ROOT }).flatMap((file) => [
      ...read(file).matchAll(/\bbg-(?:linear|radial|conic)-|gradient\(/g),
    ])
    expect(gradients).toHaveLength(all.length)
  })

  it.each(gradients)('text is at least 4.5:1 on every stop in $file ($stops)', ({ classes, stops }) => {
    expect(stops.length).toBeGreaterThanOrEqual(2)
    const main = classes.includes('text-primary-foreground')
    for (const stop of stops) {
      for (const text of main ? ['primary-foreground'] : textTokens) {
        expect(ratio(css(text), css(stop)), `${text} on ${stop}`).toBeGreaterThanOrEqual(4.5)
      }
      const brightest = main ? 'primary-to' : 'glow'
      expect(luminance(css(stop)), `${stop} is brighter than ${brightest}`).toBeLessThanOrEqual(
        luminance(css(brightest)),
      )
    }
  })

  const utility = (name: string, property: string, part?: string) =>
    source.find(
      (d) =>
        d.property === property && d.path.join(' ') === [`@utility ${name}`, part].filter(Boolean).join(' '),
    )?.value ?? ''
  const used = (value: string) => [...value.matchAll(/var\(--([\w-]+)\)/g)].map((match) => match[1]!)

  it('footer-light is never brighter than the glow, except for its line of one pixel', () => {
    expect(used(utility('footer-light', 'background-color'))).toEqual(['card'])
    const [line = '', ...rest] = utility('footer-light', 'background-image', '&::before').split(
      /,\s*(?=radial-)/,
    )
    const [lineSize] = utility('footer-light', 'background-size', '&::before').split(/,\s*/)
    expect(line).toMatch(/^linear-gradient\(/)
    expect(lineSize).toBe('100% 1px')
    expect(utility('footer-light', 'background-repeat', '&::before')).toBe('no-repeat')
    const behind = ['card', ...rest.flatMap(used)]
    expect(behind.length).toBeGreaterThan(1)
    for (const name of behind) {
      expect(luminance(css(name)), name).toBeLessThanOrEqual(luminance(css('glow')))
    }
  })

  it('card-glow is never brighter than the glow, except for its edge', () => {
    const behind = [
      ...used(utility('card-glow', 'background-image')),
      ...used(utility('card-glow', 'background-image', '&::before')),
    ]
    expect(behind).toContain('glow')
    for (const name of behind) {
      expect(luminance(css(name)), name).toBeLessThanOrEqual(luminance(css('glow')))
    }
  })

  it("the stage's light stays out of all but the lowest 8 pixels of the header", () => {
    // Every lamp hangs 1rem below the header, and its halo reaches 1.5rem.
    expect(utility('stage-lamp', '--y')).toBe('calc(var(--header-height) + 1rem)')
    const [halo = '', beam = ''] = utility('stage-lamp', 'background-image').split(/,\s*(?=conic-)/)
    expect(halo).toMatch(/^radial-gradient\(circle at var\(--x\) var\(--y\), .* transparent 1\.5rem\)$/)
    // A beam is 18 degrees wide, and 180 degrees is straight down: no lamp may lean up to the header.
    const start = /^conic-gradient\(\s*from calc\((\d+)deg \+ var\(--turn\)\)/.exec(beam)
    expect(start).not.toBeNull()
    expect(beam).toMatch(/transparent 18deg\s*\)$/)
    const leans = [...read('app/(site)/stage.tsx').matchAll(/lean: (-?\d+)/g)].map((match) =>
      Number(match[1]),
    )
    expect(leans.length).toBeGreaterThan(0)
    for (const lean of leans) {
      expect(Number(start![1]) - Math.abs(lean)).toBeGreaterThan(90)
      expect(Number(start![1]) + 18 + Math.abs(lean)).toBeLessThan(270)
    }
  })
})

describe('motion (research R9)', () => {
  const HIDES = /^(opacity|transform|translate|scale|visibility|display|clip-path|filter|animation.*)$/
  const scrollTimeline = (p: string) => /^@supports(?!\s+not\b).*animation-timeline/.test(p)
  const motionAllowed = (p: string) => /^@media.*prefers-reduced-motion:\s*no-preference/.test(p)
  const reveal = async () => {
    const all = declarations(await build(['reveal']))
    return {
      all,
      rules: all.filter((d) => d.path.some((p) => /\.reveal(?![\w-])/.test(p))),
    }
  }

  it('reveal is driven by the scroll position', async () => {
    const { rules } = await reveal()
    expect(rules.find((d) => d.property === 'animation-timeline')?.value ?? '').toMatch(/^view\(/)
  })

  it('reveal hides content only with scroll timelines and no reduced-motion request', async () => {
    const { rules } = await reveal()
    const hiding = rules.filter((d) => HIDES.test(d.property))
    expect(hiding.length).toBeGreaterThan(0)
    const unguarded = hiding.filter((d) => !d.path.some(scrollTimeline) || !d.path.some(motionAllowed))
    expect(unguarded).toEqual([])
  })

  it('reveal moves only position and opacity', async () => {
    const { all, rules } = await reveal()
    const used = rules
      .filter((d) => /^animation(-name)?$/.test(d.property))
      .flatMap((d) => d.value.split(/\s+/))
    const frames = all.filter((d) =>
      d.path.some((p) => p.startsWith('@keyframes ') && used.includes(p.slice('@keyframes '.length))),
    )
    expect(frames.length).toBeGreaterThan(0)
    expect(frames.filter((d) => !/^(opacity|transform|translate|scale)$/.test(d.property))).toEqual([])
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
