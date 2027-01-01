import { expect, type Page } from '@playwright/test'
import type { Rgb } from '../../tests/design/colour'
import { build } from '../../tests/design/css'

/** The colours at these places of a picture, in CSS pixels. */
export async function coloursAt(page: Page, picture: Buffer, places: [number, number][]): Promise<Rgb[]> {
  return page.evaluate(
    async ({ data, places }) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')
      if (!canvas) throw new Error('no canvas')
      canvas.drawImage(image, 0, 0)
      return places.map(([x, y]) => {
        const [r = 0, g = 0, b = 0] = canvas.getImageData(Math.round(x), Math.round(y), 1, 1).data
        return [r, g, b] as const
      })
    },
    { data: picture.toString('base64'), places },
  )
}

/** The largest difference between two pictures: of any pixel, in any of red, green and blue, from 0 to 255. */
export async function largestChange(page: Page, before: Buffer, after: Buffer): Promise<number> {
  if (before.equals(after)) return 0
  return page.evaluate(
    async (pictures) => {
      const read = async (data: string) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
        const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')
        if (!canvas) throw new Error('no canvas')
        canvas.drawImage(image, 0, 0)
        return canvas.getImageData(0, 0, image.width, image.height)
      }
      const [before, after] = [await read(pictures[0]!), await read(pictures[1]!)]
      // Another size is another page.
      if (before.width !== after.width || before.height !== after.height) return 255
      let most = 0
      for (let i = 0; i < before.data.length; i++) {
        most = Math.max(most, Math.abs(before.data[i]! - after.data[i]!))
      }
      return most
    },
    [before.toString('base64'), after.toString('base64')],
  )
}

/** How far outside a letter its contrast still counts, in CSS pixels: contracts/design-tokens.md. */
const BESIDE = 2

interface Scan {
  /** The brightest colour, and where it is. */
  brightest: { colour: Rgb; at: [number, number] } | null
  /** Where a letter stands out least from what is beside it. */
  faintest: { contrast: number; letter: Rgb; beside: Rgb; at: [number, number] } | null
  /** The colours of the letters, from left to right. */
  ink: Rgb[]
}

/** Reads a picture pixel by pixel. With `letters`, only the pixels up to BESIDE outside a letter. */
async function scan(page: Page, picture: Buffer, letters?: Buffer): Promise<Scan> {
  return page.evaluate(
    async ({ picture, letters, reach }) => {
      type Colour = [number, number, number]
      const read = async (data: string) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
        const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')
        if (!canvas) throw new Error('no canvas')
        canvas.drawImage(image, 0, 0)
        return canvas.getImageData(0, 0, image.width, image.height)
      }
      const { data, width, height } = await read(picture)
      const mask = letters ? await read(letters) : null
      if (mask && (mask.width !== width || mask.height !== height)) throw new Error('two sizes of picture')

      const linear = Array.from({ length: 256 }, (_, i) =>
        i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4,
      )
      const colourAt = (i: number): Colour => [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!]
      const lightAt = (i: number) =>
        0.2126 * linear[data[i * 4]!]! +
        0.7152 * linear[data[i * 4 + 1]!]! +
        0.0722 * linear[data[i * 4 + 2]!]!
      /** How much of a pixel a letter covers: 0 to 255. */
      const cover = (i: number) => (mask ? Math.max(...mask.data.subarray(i * 4, i * 4 + 3)) : 0)
      const places = (radius: number) => {
        const found: { x: number; y: number; far: number }[] = []
        for (let y = -radius; y <= radius; y++)
          for (let x = -radius; x <= radius; x++) found.push({ x, y, far: Math.hypot(x, y) })
        return found.filter(({ far }) => far > 0 && far <= radius).sort((a, b) => a.far - b.far)
      }
      const near = places(reach)
      // The edge of a letter is half see-through, so its own colour is a little further in.
      const inside = places(reach + 6)
      const around = (x: number, y: number, steps: typeof near, wanted: (i: number) => boolean) => {
        for (const step of steps) {
          const [there, down] = [x + step.x, y + step.y]
          if (there < 0 || down < 0 || there >= width || down >= height) continue
          if (wanted(down * width + there)) return down * width + there
        }
        return null
      }

      let brightest: { colour: Colour; at: [number, number] } | null = null
      let faintest: { contrast: number; letter: Colour; beside: Colour; at: [number, number] } | null = null
      let best = -1
      const columns: (Colour | undefined)[] = []
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = y * width + x
          if (mask) {
            if (cover(i) === 255) columns[x] ??= colourAt(i)
            if (cover(i) > 0 || around(x, y, near, (at) => cover(at) > 0) === null) continue
            const letter = around(x, y, inside, (at) => cover(at) === 255)
            if (letter !== null) {
              const [dark, light] = [lightAt(i), lightAt(letter)].sort((a, b) => a - b)
              const contrast = (light! + 0.05) / (dark! + 0.05)
              if (!faintest || contrast < faintest.contrast)
                faintest = { contrast, letter: colourAt(letter), beside: colourAt(i), at: [x, y] }
            }
          }
          if (lightAt(i) > best) {
            best = lightAt(i)
            brightest = { colour: colourAt(i), at: [x, y] }
          }
        }
      }
      return { brightest, faintest, ink: columns.filter((colour) => colour !== undefined) }
    },
    { picture: picture.toString('base64'), letters: letters?.toString('base64'), reach: BESIDE },
  )
}

/**
 * The brightest colour of a picture. With `letters`, a picture of the same letters alone, white on black:
 * only the pixels up to 2 outside a letter.
 */
export async function brightest(page: Page, picture: Buffer, letters?: Buffer): Promise<Rgb> {
  const { brightest: found } = await scan(page, picture, letters)
  if (!found) throw new Error('there is nothing to measure in the picture')
  return found.colour
}

/** The letters of a picture: where they stand out least from the pixels beside them, and their colours. */
export async function lettering(page: Page, picture: Buffer, letters: Buffer) {
  const { faintest, ink } = await scan(page, picture, letters)
  if (!faintest || ink.length === 0) throw new Error('there are no letters in the picture')
  return { faintest, first: ink[0]!, last: ink.at(-1)! }
}

/** A page of our own with the site's style sheet, for classes that no page uses yet. */
export async function plant(page: Page, classes: string, body: string) {
  // An address on the site, answered here: nothing of the site itself is loaded.
  await page.route('**/planted', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  )
  await page.goto('/planted')
  await page.setContent(
    `<!doctype html><html lang="en"><head><title>Planted</title>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>${await build(classes.split(/\s+/))}</style></head><body>${body}</body></html>`,
  )
  await expect(page.locator('body')).toBeVisible()
}
