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

/**
 * The brightest colour of a picture. With `letters`, a picture of the same letters alone on black: only
 * the pixels that touch a letter on the outside.
 */
export async function brightest(page: Page, picture: Buffer, letters?: Buffer): Promise<Rgb> {
  const found = await page.evaluate(
    async ([picture, letters]) => {
      const read = async (data: string) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
        const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')
        if (!canvas) throw new Error('no canvas')
        canvas.drawImage(image, 0, 0)
        return canvas.getImageData(0, 0, image.width, image.height)
      }
      const { data, width, height } = await read(picture!)
      const mask = letters ? (await read(letters)).data : null
      const linear = Array.from({ length: 256 }, (_, i) =>
        i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4,
      )
      let best = -1
      let colour: [number, number, number] | null = null
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const at = (y * width + x) * 4
          const inked = (i: number) => mask !== null && mask[i]! + mask[i + 1]! + mask[i + 2]! > 0
          if (mask) {
            const touches = [at - 4, at + 4, at - width * 4, at + width * 4].some(inked)
            if (inked(at) || !touches) continue
          }
          const light =
            0.2126 * linear[data[at]!]! + 0.7152 * linear[data[at + 1]!]! + 0.0722 * linear[data[at + 2]!]!
          if (light > best) {
            best = light
            colour = [data[at]!, data[at + 1]!, data[at + 2]!]
          }
        }
      }
      return colour
    },
    [picture.toString('base64'), letters?.toString('base64')],
  )
  if (!found) throw new Error('there is nothing to measure in the picture')
  return found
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
