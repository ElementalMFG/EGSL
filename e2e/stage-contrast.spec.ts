import { expect, test } from '@playwright/test'
import { declarations, read } from '../tests/design/css'

// The home page's tagline stands in front of light beams, and axe cannot judge text there (FR-013,
// SC-008). This calculates the worst case from app/globals.css: every beam at its brightest, all on one
// spot, over the brightest part of the floor. Where the text falls and how long it is do not matter.

type Colour = [number, number, number]

const css = declarations(read('app/globals.css'))
const valueOf = (block: string, property: string) =>
  css.find((rule) => rule.path.length === 1 && rule.path[0] === block && rule.property === property)?.value

function token(name: string): Colour {
  const value = valueOf(':root', name) ?? ''
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value)
  if (!hex) throw new Error(`${name} is not a hex colour: ${value}`)
  return [1, 2, 3].map((i) => Number.parseInt(hex[i]!, 16)) as Colour
}

/** Every token in a value, with its strength from 0 to 1. A bare `var()` is at full strength. */
function lights(value: string): { colour: Colour; strength: number }[] {
  return [...value.matchAll(/var\((--[a-z-]+)\)(?:\s+([\d.]+)%, transparent\))?/g)].map((match) => ({
    colour: token(match[1]!),
    strength: match[2] === undefined ? 1 : Number(match[2]) / 100,
  }))
}

const brightest = (all: Colour[]) => [0, 1, 2].map((i) => Math.max(...all.map((c) => c[i]!))) as Colour

function luminance(colour: Colour): number {
  const [r, g, b] = colour.map((channel) => {
    const share = channel / 255
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

test('the tagline is at least 4.5:1 where every beam overlaps', async ({ page }) => {
  await page.goto('/')
  const lamps = await page.locator('main .stage-lamp').count()
  expect(lamps).toBeGreaterThan(0)

  const floor = brightest(
    lights(valueOf('@utility stage-floor', 'background-image') ?? '').map((l) => l.colour),
  )
  const beam = (valueOf('@utility stage-lamp', 'background-image') ?? '').split('conic-gradient(')[1] ?? ''
  // var(--x), var(--y) and var(--turn) place the beam; only the mixes colour it.
  const mixes = beam.match(/color-mix\(in srgb, var\(--[a-z-]+\) [\d.]+%, transparent\)/g) ?? []
  expect(mixes.length).toBeGreaterThan(0)
  const peak = brightest(
    mixes.flatMap(lights).map(({ colour, strength }) => colour.map((c) => c * strength) as Colour),
  )
  // `plus-lighter` adds the beams up, to white at most.
  const light = floor.map((c, i) => Math.min(255, c + lamps * peak[i]!)) as Colour

  const [layer] = lights(valueOf('@utility stage-text', 'background-color') ?? '')
  const cover = layer?.strength ?? 0
  const behind = light.map((c, i) => c * (1 - cover) + (layer?.colour[i] ?? 0) * cover) as Colour

  const contrast = (luminance(token('--foreground')) + 0.05) / (luminance(behind) + 0.05)
  expect(contrast, `on rgb(${behind.map(Math.round).join(' ')})`).toBeGreaterThanOrEqual(4.5)

  // The text really has that layer behind it, and that colour.
  const tagline = page.getByRole('main').getByText('Creating Experiences for People to Experience Creation')
  const shown = await tagline.evaluate((element) => {
    const canvas = document.createElement('canvas').getContext('2d')
    if (!canvas) throw new Error('no canvas')
    const pixel = (colour: string) => {
      canvas.clearRect(0, 0, 1, 1)
      canvas.fillStyle = colour
      canvas.fillRect(0, 0, 1, 1)
      return [...canvas.getImageData(0, 0, 1, 1).data]
    }
    const style = getComputedStyle(element)
    return { text: pixel(style.color).slice(0, 3), cover: (pixel(style.backgroundColor)[3] ?? 0) / 255 }
  })
  expect(shown.text).toEqual(token('--foreground'))
  expect(shown.cover).toBeCloseTo(cover, 1)
})
