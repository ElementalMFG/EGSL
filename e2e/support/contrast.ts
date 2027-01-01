import type { Page } from '@playwright/test'
import { contrast, luminance, over, type Rgb, rgb, steps } from '../../tests/design/colour'
import { CONTRACT, GRADIENTS } from '../../tests/design/css'

// Settles what axe leaves open: text on a gradient, on the haze or beside a glow (FR-013). The letters are
// taken away, and the ground that is then painted beside them is measured, pixel by pixel. Placeholders are
// measured everywhere: axe looks only at the colour of the field.

export interface Doubt {
  target: string
  /** Why it is measured. */
  why: string
}

/** How far outside a letter its ground counts, in CSS pixels: contracts/design-tokens.md. */
const BESIDE = 2

const token = (name: string): Rgb => rgb(CONTRACT.get(name)!)

/** The only gradients that letters may show, as the browser writes them, with every colour they pass. */
const LETTERING = new Map(
  Object.values(GRADIENTS).map(([from, to]) => [
    `linear-gradient(135deg, rgb(${token(from).join(', ')}), rgb(${token(to).join(', ')}))`,
    steps(token(from), token(to)),
  ]),
)

/** Everything as it is, without the letters. A copy of a text, such as its halo, belongs to the ground. */
const GROUND = `
  *:not([data-copy]), *::placeholder {
    -webkit-text-fill-color: transparent !important;
    text-decoration-color: transparent !important;
  }
  [data-letters-of] { background-image: none !important; }`

/** The letters in question alone, white on black. */
const LETTERS = `
  *, *::before, *::after {
    background: none !important; border-color: transparent !important; outline-color: transparent !important;
    box-shadow: none !important; text-shadow: none !important; text-decoration-color: transparent !important;
    filter: none !important; backdrop-filter: none !important; opacity: 1 !important;
    -webkit-text-fill-color: transparent !important;
  }
  html { background: #000 !important; }
  img, svg, canvas, video { visibility: hidden !important; }
  [data-doubt], [data-doubt]::placeholder { -webkit-text-fill-color: #fff !important; opacity: 1 !important; }`

interface Letters {
  id: number
  name: string
  /** The colour, and its own strength from 0 to 1. */
  ink: { colour: Rgb; alpha: number }
  /** Of the element and everything around it, multiplied. */
  opacity: number
  /** Letters that show a background instead of a colour: that background. */
  picture: string | null
  /** Something that changes the painted colours in a way that is not calculated here. */
  effect: string | null
  large: boolean
}

/** Marks the elements and reads how their letters are painted. */
const describe = (page: Page, doubts: Doubt[], inside?: string) =>
  page.evaluate(
    ({ doubts, inside }) => {
      const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })
      if (!canvas) throw new Error('no canvas')
      const inkOf = (colour: string) => {
        canvas.clearRect(0, 0, 1, 1)
        canvas.fillStyle = colour
        canvas.fillRect(0, 0, 1, 1)
        const [r = 0, g = 0, b = 0, alpha = 0] = canvas.getImageData(0, 0, 1, 1).data
        return { colour: [r, g, b] as const, alpha: alpha / 255 }
      }
      const linesOf = (element: Element) =>
        [...element.childNodes].flatMap((node) => {
          if (!(node instanceof Text) || !node.data.trim()) return []
          const range = document.createRange()
          range.selectNodeContents(node)
          return [...range.getClientRects()].map(({ left, top, width }) => ({ left, top, width }))
        })
      // The layers of a title with a halo: hidden from screen readers, and exactly under the same words.
      const hidden = '[aria-hidden="true"], [aria-hidden="true"] *'
      const read = [...document.querySelectorAll('body :not(script, style)')].filter(
        (element) => !element.matches(hidden) && linesOf(element).length > 0,
      )
      for (const copy of document.querySelectorAll(hidden)) {
        const lines = linesOf(copy)
        if (lines.length === 0) continue
        const original = read.find((element) => {
          if (element.textContent !== copy.textContent) return false
          const own = linesOf(element)
          return (
            own.length === lines.length &&
            own.every((line, i) =>
              (['left', 'top', 'width'] as const).every((side) => Math.abs(line[side] - lines[i]![side]) < 1),
            )
          )
        })
        if (original) copy.setAttribute('data-copy', '')
      }
      const found: Letters[] = []
      const gone: string[] = []
      doubts.forEach(({ target }, id) => {
        const element = document.querySelector(target)
        if (!element) return gone.push(`${target}: it is gone`)
        // What lies behind was judged when nothing was open.
        if (inside && !element.closest(inside)) return
        // Its original is measured, with this copy behind it.
        if (element.matches('[data-copy]')) return
        // An empty field is on the list twice when axe names it too.
        if (element.matches('[data-doubt]')) return
        const empty = element.matches(':placeholder-shown')
        element.setAttribute('data-doubt', String(id))
        const own = getComputedStyle(element, empty ? '::placeholder' : undefined)
        const ink = inkOf(own.webkitTextFillColor)
        let opacity = empty ? Number(own.opacity) : 1
        let effect: string | null = null
        let painter: Element | null = null
        for (let part: Element | null = element; part; part = part.parentElement) {
          const style = getComputedStyle(part)
          opacity *= Number(style.opacity)
          if (style.filter !== 'none') effect ??= `the filter ${style.filter}`
          if (style.mixBlendMode !== 'normal') effect ??= `the blend mode ${style.mixBlendMode}`
          if (style.maskImage !== 'none') effect ??= 'a mask'
          if (ink.alpha === 0 && !painter && style.backgroundClip === 'text') painter = part
        }
        painter?.setAttribute('data-letters-of', '')
        const size = Number.parseFloat(own.fontSize)
        found.push({
          id,
          name: `"${(empty ? (element.getAttribute('placeholder') ?? '') : element.textContent).trim().slice(0, 40)}" in <${element.tagName.toLowerCase()} class="${(element.getAttribute('class') ?? '').slice(0, 60)}">`,
          ink,
          opacity,
          picture: painter && getComputedStyle(painter).backgroundImage,
          effect,
          large: size >= 24 || (size >= 18.66 && Number(own.fontWeight) >= 700),
        })
      })
      return { found, gone }
    },
    { doubts, inside },
  )

async function picture(page: Page, css: string, fullPage: boolean): Promise<string> {
  const style = await page.addStyleTag({ content: css })
  const shot = await page.screenshot({ scale: 'css', fullPage })
  await style.evaluate((element: HTMLStyleElement) => element.remove())
  return shot.toString('base64')
}

/** Every colour beside the letters of these elements. An element that is not whole in the window is left out. */
async function grounds(page: Page, ids: number[], inside?: string): Promise<Map<number, Rgb[]>> {
  const ground = await picture(page, GROUND, !inside)
  const letters = await picture(page, LETTERS, !inside)
  const found = await page.evaluate(
    async ({ ground, letters, ids, inside, reach }) => {
      const read = async (data: string) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
        const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')
        if (!canvas) throw new Error('no canvas')
        canvas.drawImage(image, 0, 0)
        return canvas.getImageData(0, 0, image.width, image.height)
      }
      const [shown, mask] = [await read(ground), await read(letters)]
      const { width } = shown
      // A page may end within a pixel, which is painted or not.
      const height = Math.min(shown.height, mask.height)
      if (mask.width !== width || Math.abs(mask.height - shown.height) > 1)
        throw new Error('two sizes of picture')
      const near: [number, number][] = []
      for (let y = -reach; y <= reach; y++)
        for (let x = -reach; x <= reach; x++) if (Math.hypot(x, y) <= reach) near.push([x, y])

      const result: [number, [number, number, number][]][] = []
      for (const id of ids) {
        const element = document.querySelector(`[data-doubt="${id}"]`)
        if (!element) continue
        const boxes = [...element.childNodes].flatMap((node) => {
          if (!(node instanceof Text) || !node.data.trim()) return []
          const range = document.createRange()
          range.selectNodeContents(node)
          return [...range.getClientRects()]
        })
        // A field shows its value without a text node.
        if (boxes.length === 0) boxes.push(element.getBoundingClientRect())
        if (inside) {
          const frame = element.closest(inside)!.getBoundingClientRect()
          const whole = boxes.every(
            ({ left, top, right, bottom }) =>
              left >= Math.max(0, frame.left) - 1 &&
              top >= Math.max(0, frame.top) - 1 &&
              right <= Math.min(innerWidth, frame.right) + 1 &&
              bottom <= Math.min(innerHeight, frame.bottom) + 1,
          )
          if (!whole) continue
        }
        const [dx, dy] = inside ? [0, 0] : [scrollX, scrollY]
        const colours = new Map<number, [number, number, number]>()
        for (const box of boxes) {
          const [left, top] = [Math.max(0, Math.floor(box.left + dx)), Math.max(0, Math.floor(box.top + dy))]
          const [right, bottom] = [
            Math.min(width, Math.ceil(box.right + dx)),
            Math.min(height, Math.ceil(box.bottom + dy)),
          ]
          const covered = (x: number, y: number) =>
            x >= left && y >= top && x < right && y < bottom && mask.data[(y * width + x) * 4 + 1]! > 0
          for (let y = Math.max(0, top - reach); y < Math.min(height, bottom + reach); y++) {
            for (let x = Math.max(0, left - reach); x < Math.min(width, right + reach); x++) {
              const at = (y * width + x) * 4
              // Not on a letter, of this element or another, but close to one of its own.
              if (mask.data[at + 1]! > 0 || !near.some(([i, j]) => covered(x + i, y + j))) continue
              const [r, g, b] = [shown.data[at]!, shown.data[at + 1]!, shown.data[at + 2]!]
              colours.set((r << 16) | (g << 8) | b, [r, g, b])
            }
          }
        }
        result.push([id, [...colours.values()]])
      }
      return result
    },
    { ground, letters, ids, inside, reach: BESIDE },
  )
  return new Map(found)
}

function verdict({ ink, opacity, picture, effect, large }: Letters, ground: Rgb[]): string | null {
  if (effect) return `it stands under ${effect}`
  // Seen through, a panel and its text mix with what is behind them, and a picture cannot tell them apart.
  if (opacity !== 1) return `it or something around it has an opacity of ${opacity}`
  if (ground.length === 0) return 'no letter of it is painted'
  let needed = large ? 3 : 4.5
  let colours: (beside: Rgb) => readonly Rgb[]
  if (ink.alpha === 0) {
    // The one exception from the usual rule: letters that show a gradient.
    const allowed = picture === null ? undefined : LETTERING.get(picture)
    if (!allowed) return `its letters show ${picture ?? 'nothing'}`
    if (!large) return 'its gradient letters are too small'
    needed = 3
    colours = () => allowed
  } else {
    colours = (beside) => [over(ink.colour, ink.alpha, beside)]
  }
  let worst = { share: Infinity, letter: ground[0]!, beside: ground[0]! }
  for (const beside of ground) {
    const shown = colours(beside)
    // A ground as bright as some step of the gradient hides that step.
    for (const letter of shown) {
      const share = contrast(letter, beside)
      if (share < worst.share) worst = { share, letter, beside }
    }
  }
  if (worst.share >= needed) return null
  const lit = luminance(worst.beside) > luminance(worst.letter) ? 'brighter' : 'darker'
  return `${worst.share.toFixed(2)}:1 instead of ${needed}:1, rgb(${worst.letter.map(Math.round).join()}) on the ${lit} rgb(${worst.beside.join()})`
}

/** Every empty field that can be used and shows a placeholder. */
const placeholders = (page: Page): Promise<Doubt[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll(':placeholder-shown:not(:disabled)')]
      .filter((field) => field.checkVisibility() && field.getAttribute('placeholder')?.trim())
      .map((field, i) => {
        field.setAttribute('data-placeholder-shown', String(i))
        return { target: `[data-placeholder-shown="${i}"]`, why: 'it does not look at placeholders' }
      }),
  )

/**
 * Those of the doubted texts, and of all placeholders, that cannot be read well enough. `inside` leaves out
 * what lies behind.
 */
export async function unreadable(page: Page, undecided: Doubt[], inside?: string): Promise<string[]> {
  const doubts = undecided.concat(await placeholders(page))
  if (doubts.length === 0) return []
  // Further down, the header that stays in place would lie over the title and count as its ground.
  if (!inside) await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  const { found, gone } = await describe(page, doubts, inside)
  const measured = new Map<number, Rgb[]>()
  let left = found.map(({ id }) => id)
  while (left.length > 0) {
    if (inside) {
      // A part of a sheet or list may have to be scrolled to.
      await page
        .locator(`[data-doubt="${left[0]}"]`)
        .evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
    }
    const now = await grounds(page, left, inside)
    for (const [id, colours] of now) measured.set(id, colours)
    // What cannot be brought into the window whole is reported, not passed.
    if (!now.has(left[0]!)) measured.set(left[0]!, [])
    left = left.filter((id) => !measured.has(id))
  }
  await page.evaluate(() => {
    for (const mark of ['data-doubt', 'data-letters-of', 'data-copy', 'data-placeholder-shown'])
      for (const element of document.querySelectorAll(`[${mark}]`)) element.removeAttribute(mark)
  })
  return gone.concat(
    found.flatMap((letters) => {
      const fault = verdict(letters, measured.get(letters.id) ?? [])
      return fault === null ? [] : [`${letters.name}: ${fault} (axe: ${doubts[letters.id]!.why})`]
    }),
  )
}
