import type { Locator, Page } from '@playwright/test'
import type { Tone } from '../../lib/design/tones'

/** Where each gradient starts, and its middle: contracts/design-tokens.md. The far ends of two are the same cyan. */
const FIRST_HALF: Record<Tone, [from: number[], middle: number[]]> = {
  neon: [
    [0, 255, 136],
    [3, 219, 174],
  ],
  audio: [
    [139, 92, 246],
    [73, 137, 229],
  ],
  lighting: [
    [255, 133, 0],
    [255, 194, 0],
  ],
}

export type Shares = Record<Tone, number>

/** For each tone, how much of a picture shows the first half of its gradient: 0 to 1. */
export function gradientShares(page: Page, picture: Buffer): Promise<Shares> {
  return page.evaluate(
    async ({ picture, halves }) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${picture}`)).blob())
      const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')
      if (!canvas) throw new Error('no canvas')
      canvas.drawImage(image, 0, 0)
      const { data } = canvas.getImageData(0, 0, image.width, image.height)
      const share = ([from, middle]: [number[], number[]]) => {
        const along = from.map((value, i) => middle[i]! - value)
        const length = along.reduce((sum, step) => sum + step * step, 0)
        let found = 0
        for (let i = 0; i < data.length; i += 4) {
          const off = from.map((value, c) => data[i + c]! - value)
          const at = Math.min(
            1,
            Math.max(0, off.reduce((sum, step, c) => sum + step * along[c]!, 0) / length),
          )
          if (Math.hypot(...off.map((step, c) => step - at * along[c]!)) < 24) found++
        }
        return found / (data.length / 4)
      }
      return { neon: share(halves.neon), audio: share(halves.audio), lighting: share(halves.lighting) }
    },
    { picture: picture.toString('base64'), halves: FIRST_HALF },
  )
}

/** The same for a part of the page, as it is painted. */
export const paintedShares = async (page: Page, part: Locator) =>
  gradientShares(page, await part.screenshot({ animations: 'allow' }))
