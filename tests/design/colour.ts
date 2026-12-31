// Colour arithmetic for the tests of the look, here and in e2e/.

export type Rgb = readonly [number, number, number]

export function rgb(hex: string): Rgb {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`${hex} is not a six-digit hex colour`)
  return [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as unknown as Rgb
}

/** Relative luminance, as WCAG defines it. */
export function luminance(colour: Rgb): number {
  const [r, g, b] = colour.map((channel) => {
    const share = channel / 255
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

export function contrast(a: Rgb, b: Rgb): number {
  const [dark, light] = [luminance(a), luminance(b)].toSorted((x, y) => x - y)
  return (light! + 0.05) / (dark! + 0.05)
}

/** What a browser paints for `top` at this strength over an opaque colour; also a step of a gradient. */
export const over = (top: Rgb, strength: number, bottom: Rgb): Rgb =>
  top.map((channel, i) => channel * strength + bottom[i]! * (1 - strength)) as unknown as Rgb

/** A hundred and one steps from one end of a gradient to the other. */
export const steps = (from: Rgb, to: Rgb): Rgb[] =>
  Array.from({ length: 101 }, (_, i) => over(to, i / 100, from))

/** The lowest contrast of any of these with any of those. */
export const weakest = (some: readonly Rgb[], others: readonly Rgb[]): number =>
  Math.min(...some.flatMap((a) => others.map((b) => contrast(a, b))))

/** The hue in degrees, or null for a colour too grey to have one. */
export function hue([r, g, b]: Rgb): number | null {
  const max = Math.max(r, g, b)
  const range = max - Math.min(r, g, b)
  if (range < 40) return null
  const sixth = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4
  return sixth * 60
}
