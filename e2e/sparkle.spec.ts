import { expect as base, test, type Locator, type Page } from '@playwright/test'
import { visit } from './support/visit'

// The drifting sparkle, its pause button and the other endless movement (T050; FR-011, FR-012, FR-023,
// SC-010, US2 scenario 9). Every wait here counts frames or pictures, never time, so that a busy machine
// only makes the tests slower.

const PAGE = '/design/sparkle'

const expect = base.configure({ timeout: 15_000 })
test.describe.configure({ timeout: 90_000 })

interface Probe {
  /** How often a picture was drawn: all draw calls made in one go count as one. */
  pictures: number
  /** The drawing context the page asked for, if any. */
  gl: WebGL2RenderingContext | null
  /** How often the page asked for a finished program in the task that started it, which waits for the compiler. */
  waits: number
  /** Waits until the browser has shown this many frames. */
  frames(count: number): Promise<void>
  /** Hides or shows the tab. As in a real hidden tab, no animation frames come while it is hidden. */
  hide(hidden: boolean): void
  /** Keeps the last two pictures from now on, blurred by this many CSS pixels. */
  watch(blur: number): void
  /** How far the dots moved on average between the last two pictures, in CSS pixels. */
  moved(): { x: number; y: number }
  /** The part of the last picture that is clearly lit, from 0 to 1, and all its values. */
  look(): { lit: number; values: string }
}

declare global {
  interface Window {
    sparkle: Probe
  }
}

interface Machine {
  /** Milliseconds between the frames of a pretended screen. It follows the page's clock. */
  frame?: number
  webgl?: boolean
  /** Without it, dots are asked for but not painted, as if the graphics chip needed no time for them. */
  paint?: boolean
}

/** Must run before the page loads. */
async function probe(page: Page, { frame, webgl = true, paint = true }: Machine = {}) {
  await page.addInitScript(
    ({ frame, webgl, paint }) => {
      const nativeFrame = window.requestAnimationFrame.bind(window)
      const nativeCancel = window.cancelAnimationFrame.bind(window)
      const ask = (callback: FrameRequestCallback) =>
        frame ? window.setTimeout(() => callback(performance.now()), frame) : nativeFrame(callback)

      let hidden = false
      const held = new Map<number, FrameRequestCallback>()
      window.requestAnimationFrame = (callback) => {
        const id = ask((time) => {
          if (hidden) held.set(id, callback)
          else callback(time)
        })
        return id
      }
      window.cancelAnimationFrame = (id) => {
        held.delete(id)
        if (frame) window.clearTimeout(id)
        else nativeCancel(id)
      }
      Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: () => hidden })
      Object.defineProperty(Document.prototype, 'visibilityState', {
        configurable: true,
        get: () => (hidden ? 'hidden' : 'visible'),
      })

      // The brightness of the last two pictures at half size, which is quick to read. With a blur, a dot is
      // wider than the step it takes from one picture to the next.
      const SCALE = 2
      let blur: number | null = null
      let size = { width: 0, height: 0 }
      let last: Float32Array | null = null
      let before: Float32Array | null = null
      const copy = (canvas: HTMLCanvasElement, blur: number) => {
        size = {
          width: Math.ceil(canvas.clientWidth / SCALE),
          height: Math.ceil(canvas.clientHeight / SCALE),
        }
        const paper = new OffscreenCanvas(size.width, size.height).getContext('2d', {
          willReadFrequently: true,
        })!
        paper.fillRect(0, 0, size.width, size.height)
        if (blur) paper.filter = `blur(${blur / SCALE}px)`
        paper.drawImage(canvas, 0, 0, size.width, size.height)
        const { data } = paper.getImageData(0, 0, size.width, size.height)
        const values = new Float32Array(data.length / 4)
        for (let i = 0; i < values.length; i++) {
          values[i] = Math.max(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!)
        }
        return values
      }

      const probe: Probe = {
        pictures: 0,
        gl: null,
        waits: 0,
        frames: (count) =>
          new Promise((resolve) => {
            const next = () => (count-- > 0 ? nativeFrame(next) : resolve())
            next()
          }),
        hide(next) {
          hidden = next
          document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
          if (hidden) return
          nativeFrame((time) => {
            for (const [id, callback] of [...held]) if (held.delete(id)) callback(time)
          })
        },
        watch(by) {
          blur = by
          last = before = null
        },
        moved() {
          if (!last || !before || last.length !== before.length) throw new Error('two pictures are needed')
          // The least-squares answer to "by how much was the picture pushed": dots that move in opposite
          // directions, or only twinkle, cancel each other out.
          const { width, height } = size
          let [xt, xx, yt, yy] = [0, 0, 0, 0]
          for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
              const at = y * width + x
              const dx = (before[at + 1]! - before[at - 1]! + last[at + 1]! - last[at - 1]!) / 4
              const dy =
                (before[at + width]! - before[at - width]! + last[at + width]! - last[at - width]!) / 4
              const dt = last[at]! - before[at]!
              xt += dx * dt
              xx += dx * dx
              yt += dy * dt
              yy += dy * dy
            }
          }
          if (!xx || !yy) throw new Error('the picture is empty')
          return { x: (-xt / xx) * SCALE, y: (-yt / yy) * SCALE }
        },
        look() {
          if (!last) throw new Error('no picture yet')
          return { lit: last.filter((value) => value > 40).length / last.length, values: last.join() }
        },
      }
      window.sparkle = probe

      let drawing = false
      const drawn = () => {
        if (drawing) return
        drawing = true
        // Runs when the page's own code is done, while the picture can still be read.
        queueMicrotask(() => {
          drawing = false
          probe.pictures++
          const canvas = probe.gl?.canvas
          if (blur === null || !(canvas instanceof HTMLCanvasElement)) return
          before = last
          last = copy(canvas, blur)
        })
      }
      const gl = WebGL2RenderingContext.prototype
      const { drawArrays, drawElements, drawArraysInstanced, drawElementsInstanced } = gl
      const { linkProgram, getProgramParameter } = gl
      let linking = false
      gl.linkProgram = function (program) {
        linking = true
        const { port1, port2 } = new MessageChannel()
        port1.onmessage = () => (linking = false)
        port2.postMessage(null)
        linkProgram.call(this, program)
      }
      gl.getProgramParameter = function (program, name) {
        if (linking && name === this.LINK_STATUS) probe.waits++
        return getProgramParameter.call(this, program, name) as unknown
      }
      gl.drawArrays = function (...values) {
        drawn()
        if (paint) drawArrays.apply(this, values)
      }
      gl.drawElements = function (...values) {
        drawn()
        if (paint) drawElements.apply(this, values)
      }
      gl.drawArraysInstanced = function (...values) {
        drawn()
        if (paint) drawArraysInstanced.apply(this, values)
      }
      gl.drawElementsInstanced = function (...values) {
        drawn()
        if (paint) drawElementsInstanced.apply(this, values)
      }

      const getContext = HTMLCanvasElement.prototype.getContext as (
        this: HTMLCanvasElement,
        kind: string,
        options?: object,
      ) => RenderingContext | null
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        kind: string,
        options?: object,
      ) {
        if (!webgl && kind.includes('webgl')) return null
        // Browsers call drawing without a graphics chip a caveat; the tests must run there too.
        const context = getContext.call(this, kind, { ...options, failIfMajorPerformanceCaveat: false })
        if (context instanceof WebGL2RenderingContext) probe.gl = context
        return context
      } as typeof HTMLCanvasElement.prototype.getContext
    },
    { frame, webgl, paint },
  )
}

const pictures = (page: Page) => page.evaluate(() => window.sparkle.pictures)
const frames = (page: Page, count: number) => page.evaluate((count) => window.sparkle.frames(count), count)

/** New pictures appear. */
async function expectDrawing(page: Page) {
  const before = await pictures(page)
  await expect.poll(() => pictures(page), 'the sparkle draws').toBeGreaterThan(before + 2)
}

/** No new picture in 30 frames, where a running sparkle draws about 15. */
const expectStill = (page: Page, when: string) =>
  expect
    .poll(async () => {
      const before = await pictures(page)
      await frames(page, 30)
      return (await pictures(page)) - before
    }, `pictures drawn in 30 frames ${when}`)
    .toBe(0)

// Exactly one: a second match would make every use of it fail.
const pauseButton = (page: Page) =>
  page.getByRole('button', { name: /\b(pause|play|resume|start|continue)\b/i })

/** Either the name says what a press will do, or the button stays "Pause …" and is shown as pressed. */
async function expectButton(button: Locator, state: 'playing' | 'paused') {
  await expect(async () => {
    const pressed = await button.getAttribute('aria-pressed', { timeout: 1000 })
    const says = pressed === null && state === 'paused' ? /\b(play|resume|start|continue)\b/i : /\bpause\b/i
    await base(button).toHaveAccessibleName(says, { timeout: 1000 })
    if (pressed !== null) expect(pressed).toBe(String(state === 'paused'))
  }, `the button says that the page is ${state}`).toPass({ timeout: 15_000 })
}

/** What moves for ever by style sheet: "breathe" and "cue" on this page. */
const endless = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((one) => one.timeline instanceof DocumentTimeline && one.playState === 'running')
      .filter((one) => one.effect?.getComputedTiming().endTime === Infinity)
      .map((one) => (one instanceof CSSAnimation ? one.animationName : 'unnamed'))
      .sort(),
  )
const expectEndless = (page: Page, names: string[]) =>
  expect.poll(() => endless(page), 'what moves for ever by style sheet').toEqual(names)
const STYLED = ['breathe', 'cue']

/** Whether a visitor can see the still dots. */
const stillDots = (page: Page) =>
  page.locator('.still-sparkles').evaluateAll((all) =>
    all.some((element) => {
      const { width, height } = element.getBoundingClientRect()
      return (
        width * height > 0 &&
        element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        getComputedStyle(element).backgroundImage !== 'none'
      )
    }),
  )
const expectStillDots = (page: Page, shown: boolean) =>
  expect.poll(() => stillDots(page), 'the still dots are shown').toBe(shown)

/**
 * What a visitor sees of the canvas, with everything else on the page taken away: how many pixels are lit,
 * the brightest one at the words of the hero, and the whole picture. The hero is the closest part of the
 * page around the canvas that also holds the title with a halo.
 */
async function seen(page: Page) {
  const shot = await page.screenshot({
    scale: 'css',
    // What is around the canvas only loses its paint: a hidden part would also lose its mask.
    style: `:not(canvas, :has(canvas)) { visibility: hidden !important }
      :has(canvas) { background: none !important; border-color: transparent !important;
        box-shadow: none !important; color: transparent !important }
      :has(canvas)::before, :has(canvas)::after { display: none !important }
      html:root, html:root > body { background: black !important }`,
  })
  const picture = shot.toString('base64')
  const measured = await page.evaluate(async (picture) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${picture}`)).blob())
    const paper = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    paper.drawImage(image, 0, 0)
    const { data, width, height } = paper.getImageData(0, 0, image.width, image.height)
    const light = (x: number, y: number) =>
      Math.max(...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 3))

    let hero: Element | null =
      window.sparkle.gl?.canvas instanceof HTMLCanvasElement ? window.sparkle.gl.canvas : null
    while (hero && !hero.querySelector('.title-breath')) hero = hero.parentElement
    let words = 0
    let atWords = 0
    const texts = document.createTreeWalker(hero ?? document.createElement('div'), NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const text = texts.currentNode
      // Buttons bring their own background, and the cue is a mark, not words.
      if (!text.textContent?.trim() || text.parentElement?.closest('a, button, .cue, [aria-hidden="true"]'))
        continue
      const range = document.createRange()
      range.selectNodeContents(text)
      for (const box of range.getClientRects()) {
        words++
        for (let y = Math.max(0, Math.floor(box.top)); y < Math.min(height, box.bottom); y++) {
          for (let x = Math.max(0, Math.floor(box.left)); x < Math.min(width, box.right); x++) {
            atWords = Math.max(atWords, light(x, y))
          }
        }
      }
    }
    let lit = 0
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (light(x, y) > 40) lit++
    return { lit, words, atWords }
  }, picture)
  return { ...measured, picture }
}

/** The brightest pixel of the canvas, of 255, at the words that a test has planted, as far as they show. */
const brightestAt = (page: Page, selector: string) =>
  page.evaluate((selector) => {
    const canvas = window.sparkle.gl!.canvas as HTMLCanvasElement
    const from = canvas.getBoundingClientRect()
    const scale = canvas.width / from.width
    const paper = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', {
      willReadFrequently: true,
    })!
    paper.fillRect(0, 0, canvas.width, canvas.height)
    paper.drawImage(canvas, 0, 0)

    const planted = document.querySelector(selector)!
    const shown = planted.getBoundingClientRect()
    const texts = document.createTreeWalker(planted, NodeFilter.SHOW_TEXT)
    let brightest = 0
    while (texts.nextNode()) {
      const range = document.createRange()
      range.selectNodeContents(texts.currentNode)
      for (const box of range.getClientRects()) {
        const x = (Math.max(box.left, shown.left) - from.left) * scale
        const y = (Math.max(box.top, shown.top) - from.top) * scale
        const width = (Math.min(box.right, shown.right) - from.left) * scale - x
        const height = (Math.min(box.bottom, shown.bottom) - from.top) * scale - y
        if (width < 1 || height < 1) continue
        const { data } = paper.getImageData(x, y, width, height)
        data.forEach((value, i) => {
          if (i % 4 !== 3) brightest = Math.max(brightest, value)
        })
      }
    }
    return brightest
  }, selector)

/** The script files that hold the drawing code, as they are requested. */
async function drawingScripts(page: Page, answer: 'send' | 'fail' = 'send') {
  const found: string[] = []
  await page.route('**/*.js*', async (route) => {
    const response = await route.fetch()
    const drawing = /\bdraw(Arrays|Elements)/.test(await response.text())
    if (drawing) found.push(route.request().url())
    if (drawing && answer === 'fail') await route.abort()
    else await route.fulfill({ response })
  })
  return found
}

/** Keeps the page's `load` event waiting for a picture until the returned function is called. */
async function holdLoad(page: Page) {
  const released = Promise.withResolvers<void>()
  await page.route('**/held.svg', async (route) => {
    await released.promise
    await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' })
  })
  await page.addInitScript(() => {
    new Image().src = '/held.svg'
  })
  return released.resolve
}

const errors = new WeakMap<Page, string[]>()

test.beforeEach(({ page }) => {
  const seen: string[] = []
  errors.set(page, seen)
  page.on('console', (message) => {
    if (message.type() === 'error') seen.push(message.text())
  })
  page.on('pageerror', (error) => seen.push(String(error)))
})

test.afterEach(({ page }) => {
  expect(errors.get(page), 'errors in the console').toEqual([])
})

test('small bright dots drift on a canvas behind the title', async ({ page }) => {
  await probe(page)
  await visit(page, PAGE)
  await expectDrawing(page)
  await expectStillDots(page, false)

  await page.evaluate(() => window.sparkle.watch(0))
  await expectDrawing(page)
  const first = await page.evaluate(() => window.sparkle.look())
  expect(first.lit, 'the lit part of the canvas').toBeGreaterThan(0)
  expect(first.lit, 'the lit part of the canvas').toBeLessThan(0.1)
  await expectDrawing(page)
  const second = await page.evaluate(() => window.sparkle.look())
  expect(second.values === first.values, 'the dots have not moved').toBe(false)

  const order = await page.evaluate(() => {
    const canvas = window.sparkle.gl!.canvas as HTMLCanvasElement
    const title = document.querySelector('.title-breath')
    if (!title) return 'there is no title with a halo'
    title.scrollIntoView({ block: 'center', behavior: 'instant' })
    // Lets the browser tell what lies on what, also for parts that ignore the pointer.
    const style = document.head.appendChild(document.createElement('style'))
    style.textContent = '* { pointer-events: auto !important }'
    const box = title.getBoundingClientRect()
    const stack = document.elementsFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    style.remove()
    const [above, below] = [stack.indexOf(title), stack.indexOf(canvas)]
    return below < 0 ? 'the canvas is not behind the title' : above < below ? 'behind' : 'in front'
  })
  expect(order).toBe('behind')
})

test('a visitor sees dots move around the words, never at them, and stand still after a pause', async ({
  page,
}) => {
  await page.clock.install()
  await probe(page)
  await visit(page, PAGE)
  await expectDrawing(page)
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)

  const shots: Awaited<ReturnType<typeof seen>>[] = []
  for (let shot = 0; shot < 12; shot++) {
    // Far enough apart for the dots to be in other places.
    await page.clock.runFor(1500)
    shots.push(await seen(page))
  }
  // Around the words of a phone there is little room, so some pictures may have no dot at all.
  const lit = new Set(shots.filter(({ lit }) => lit > 0).map(({ picture }) => picture))
  expect(lit.size, 'different pictures with dots, of 12').toBeGreaterThanOrEqual(4)
  expect(shots[0]!.words, 'lines of words in the hero').toBeGreaterThan(0)
  // Of 255. A dot at a letter would take its contrast away.
  const brightest = shots.map(({ atWords }) => atWords)
  expect(
    Math.max(...brightest),
    `the brightest pixel at the words in each picture: ${brightest}`,
  ).toBeLessThan(16)

  await page.clock.resume()
  await pauseButton(page).click()
  await expectStill(page, 'while paused')
  const paused = await seen(page)
  await frames(page, 30)
  expect((await seen(page)).picture === paused.picture, 'the picture stands still').toBe(true)
})

// The canvas must keep its picture to be read outside the drawing code.
const keepPictures = (page: Page) =>
  page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext as (kind: string, options?: object) => unknown
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      options?: object,
    ) {
      return getContext.call(this, kind, { ...options, preserveDrawingBuffer: true })
    } as typeof HTMLCanvasElement.prototype.getContext
  })

for (const { where, into, count } of [
  { where: 'in the header, which lies over the canvas', into: 'header', count: 1 },
  { where: 'past the most pieces of text it can tell apart', into: 'section', count: 200 },
]) {
  test(`no dot is at words ${where}`, async ({ page }) => {
    await probe(page)
    await keepPictures(page)
    await visit(page, PAGE)
    await expectDrawing(page)
    await page.evaluate(
      ({ into, count }) => {
        const words = document.createElement('div')
        words.id = 'planted'
        words.style.cssText = `position: absolute; inset: 0 0 auto; height: 90svh; overflow: hidden;
          font-size: 24px; line-height: 40px`
        for (let i = 0; i < count; i++) {
          // Many small pieces, or one that fills the box.
          words.append(
            Object.assign(document.createElement('div'), {
              textContent: 'words '.repeat(count === 1 ? 2000 : 4),
              style: count === 1 ? '' : 'float: left; width: 12.5%; white-space: nowrap',
            }),
          )
        }
        document.querySelector(into === 'header' ? 'header' : 'main section')!.append(words)
      },
      { into, count },
    )
    const brightest: number[] = []
    for (let picture = 0; picture < 6; picture++) {
      await expectDrawing(page)
      brightest.push(await brightestAt(page, '#planted'))
    }
    expect(Math.max(...brightest), `the brightest pixel in each picture: ${brightest}`).toBeLessThan(16)
  })
}

// The open menu hides the page from screen readers, but the page still shows through the veil.
test('no dot is at the words behind the open phone menu', async ({ page }) => {
  await probe(page)
  await keepPictures(page)
  await visit(page, PAGE, { width: 390, height: 844 })
  await page.evaluate(() => {
    const words = document.createElement('p')
    words.id = 'planted'
    words.textContent = 'words '.repeat(2000)
    words.style.cssText = `position: absolute; inset: 0 0 auto; height: 90svh; overflow: hidden; margin: 0;
      font-size: 24px; line-height: 40px`
    document.querySelector('main section')!.append(words)
  })
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
  const brightest: number[] = []
  for (let picture = 0; picture < 6; picture++) {
    await expectDrawing(page)
    brightest.push(await brightestAt(page, '#planted'))
  }
  expect(Math.max(...brightest), `the brightest pixel in each picture: ${brightest}`).toBeLessThan(16)
})

test('the copies behind the title take none of the places for words', async ({ page }) => {
  await probe(page)
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const { uniform1i, uniform4fv } = gl
    let count = 0
    // The only whole number the shader gets is how many boxes of words follow.
    gl.uniform1i = function (place, value) {
      count = value
      uniform1i.call(this, place, value)
    }
    gl.uniform4fv = function (
      this: WebGL2RenderingContext,
      place: WebGLUniformLocation | null,
      values: Float32List,
    ) {
      const boxes = Array.from({ length: count }, (_, i) => Array.from(values).slice(i * 4, i * 4 + 4))
      document.documentElement.dataset.boxes = boxes.map((box) => box.map(Math.round).join()).join(' ')
      uniform4fv.call(this, place, values)
    } as typeof gl.uniform4fv
  })
  await visit(page, PAGE)
  await expectDrawing(page)
  const boxes = (await page.locator('html').getAttribute('data-boxes'))!.split(' ')
  expect(boxes.length).toBeGreaterThan(2)
  expect(
    boxes.filter((box, i) => boxes.indexOf(box) !== i),
    'boxes sent twice',
  ).toEqual([])
})

for (const change of ['the text', 'the spacing', 'the font'] as const) {
  test(`while paused, no dot stays at words when ${change} changes`, async ({ page }) => {
    await probe(page)
    await keepPictures(page)
    await visit(page, PAGE)
    // The style of the late font is there from the start, so that only its file arrives while paused.
    const { promise: released, resolve: release } = Promise.withResolvers<void>()
    const font = await page.evaluate(
      () => performance.getEntriesByType('resource').find(({ name }) => name.endsWith('.woff2'))!.name,
    )
    await page.route('**/late.woff2', async (route) => {
      await released
      await route.fulfill({ response: await page.request.get(font) })
    })
    await page.addStyleTag({
      content: `@font-face { font-family: Late; src: url(/late.woff2); size-adjust: 800%; font-display: swap }`,
    })
    await page.evaluate(() => {
      const words = document.createElement('p')
      words.id = 'planted'
      words.textContent = 'words\n'.repeat(20)
      // It never changes the size of the hero, which would draw a new picture by itself.
      words.style.cssText = `position: absolute; inset: 0 auto auto 0; max-width: 100%; height: 90svh;
        overflow: hidden; margin: 0; text-align: left; font: 50px / 50px Late, monospace; white-space: pre`
      document.querySelector('main section')!.append(words)
    })
    await expectDrawing(page)
    await pauseButton(page).click()
    await expectStill(page, 'while paused')
    const before = await page.locator('#planted').boundingBox()

    if (change === 'the text') {
      await page.evaluate(() => {
        document.querySelector('#planted')!.firstChild!.nodeValue = `${'words '.repeat(20)}\n`.repeat(20)
      })
    } else if (change === 'the spacing') {
      await page.addStyleTag({ content: '#planted { letter-spacing: 3em !important }' })
    } else {
      release()
    }
    await expect
      .poll(async () => (await page.locator('#planted').boundingBox())!.width, 'the words have changed')
      .not.toBe(before!.width)
    await expect
      .poll(() => brightestAt(page, '#planted'), 'the brightest pixel at the words')
      .toBeLessThan(16)
    await expectStill(page, 'after the change')
  })
}

test('it does not wait for the compiler of the graphics chip', async ({ page }) => {
  await probe(page)
  await visit(page, PAGE)
  await expectDrawing(page)
  expect(await page.evaluate(() => window.sparkle.waits)).toBe(0)
})

test('the sparkle is loaded only after the page, and the text does not wait for it', async ({ page }) => {
  const scripts = await drawingScripts(page)
  const release = await holdLoad(page)
  await probe(page)
  await page.goto(PAGE, { waitUntil: 'commit' })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // The page's scripts work, so anything that does not wait for the page would start now.
  await expect(pauseButton(page)).toBeVisible()
  await frames(page, 60)
  expect(await page.evaluate(() => document.readyState)).toBe('interactive')
  expect(scripts, 'drawing scripts requested before the page has loaded').toEqual([])
  expect(await pictures(page)).toBe(0)

  release()
  await expectDrawing(page)
  expect(scripts).not.toEqual([])
})

// The page's clock is moved by hand, so the outcome does not depend on the speed of the machine.
for (const { screen, frame } of [
  { screen: 'normal', frame: 17 },
  { screen: 'fast', frame: 6 },
]) {
  test(`it draws 1 to 31 pictures in each second on a ${screen} screen`, async ({ page }) => {
    await page.clock.install()
    await probe(page, { frame })
    await visit(page, PAGE)
    await expectDrawing(page)
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)
    await page.evaluate(() => {
      const count = () => {
        document.body.dataset.frames = String(Number(document.body.dataset.frames ?? 0) + 1)
        requestAnimationFrame(count)
      }
      requestAnimationFrame(count)
    })
    const drawn: number[] = []
    for (let second = 0; second < 4; second++) {
      const before = await pictures(page)
      await page.clock.runFor(1000)
      drawn.push((await pictures(page)) - before)
    }
    const shown = Number(await page.locator('body').getAttribute('data-frames'))
    expect(shown / 4, 'the pretended screen works').toBeGreaterThan(900 / frame)
    expect(Math.min(...drawn), `pictures in each second: ${drawn}`).toBeGreaterThanOrEqual(1)
    expect(Math.max(...drawn), `pictures in each second: ${drawn}`).toBeLessThanOrEqual(31)
  })
}

// Long tasks themselves cannot be counted here: on a busy machine, or one that paints with the processor, even
// a harmless sparkle waits longer than 50 milliseconds now and then. So this measures the processor time
// that the page's main thread spends, in which waiting does not count.
test('a picture costs too little work to hold up the page, even on a slow phone', async ({ page }) => {
  await probe(page)
  await visit(page, PAGE)
  await expectDrawing(page)
  const session = await page.context().newCDPSession(page)
  await session.send('Performance.enable', { timeDomain: 'threadTicks' })
  const work = async () => {
    const { metrics } = await session.send('Performance.getMetrics')
    const seconds = metrics.find(({ name }) => name === 'TaskDuration')?.value
    if (seconds === undefined) throw new Error('the browser does not report its work')
    return { ms: seconds * 1000, pictures: await pictures(page) }
  }
  const before = await work()
  await expect.poll(() => pictures(page)).toBeGreaterThanOrEqual(before.pictures + 60)
  const after = await work()
  const each = (after.ms - before.ms) / (after.pictures - before.pictures)
  // A long task is one of 50 milliseconds, and a phone is about four times slower.
  expect(each, 'milliseconds of work for each picture').toBeLessThan(50 / 4)
  expect(each, 'the work is really measured').toBeGreaterThan(0)
})

test('a press is answered within 200 milliseconds on a processor four times slower', async ({ page }) => {
  // Painting without a graphics chip says nothing about the sparkle.
  await probe(page, { paint: false })
  await visit(page, PAGE)
  await expectDrawing(page)
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const button = pauseButton(page)
  const answers: number[] = []
  for (let press = 0; press < 5; press++) {
    const answer = page.evaluate(
      () =>
        new Promise<number>((resolve) =>
          window.addEventListener(
            'click',
            ({ timeStamp }) =>
              // The first task after the next frame.
              void window.sparkle.frames(1).then(() => {
                const { port1, port2 } = new MessageChannel()
                port1.onmessage = () => resolve(performance.now() - timeStamp)
                port2.postMessage(null)
              }),
            { capture: true, once: true },
          ),
        ),
    )
    await button.click()
    answers.push(await answer)
    await expectButton(button, 'paused')
    await button.click()
    await expectDrawing(page)
  }
  const median = answers.toSorted((a, b) => a - b)[2]
  expect(median, `answers after ${answers.map(Math.round)} ms`).toBeLessThan(200)
})

test('the button pauses and resumes all endless movement, and says its state', async ({ page }) => {
  await probe(page)
  await visit(page, PAGE)
  await expectDrawing(page)
  const button = pauseButton(page)
  await expect(button).toBeInViewport()
  const box = await button.boundingBox()
  expect(Math.min(box!.width, box!.height), 'the smaller side of the button').toBeGreaterThanOrEqual(44)
  await expectButton(button, 'playing')
  await expectEndless(page, STYLED)

  await button.click()
  await expectButton(button, 'paused')
  await expectStill(page, 'while paused')
  await expectEndless(page, [])

  // Neither pointing nor scrolling moves it now, and coming back into view does not start it.
  await page.evaluate(() => (document.body.style.paddingBottom = '300vh'))
  await page.mouse.move(50, 200)
  await page.mouse.move(300, 400, { steps: 10 })
  for (const top of [50, 100_000, 0]) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), top)
    await expectStill(page, 'while paused')
  }

  await button.click()
  await expectButton(button, 'playing')
  await expectDrawing(page)
  await expectEndless(page, STYLED)
})

test('the button works by keyboard', async ({ page }) => {
  await probe(page)
  await visit(page, PAGE)
  await expectDrawing(page)
  const button = pauseButton(page)
  await expect(async () => {
    await page.keyboard.press('Tab')
    expect(await button.evaluate((element) => element === document.activeElement)).toBe(true)
  }, 'Tab reaches the button').toPass({ intervals: [0] })

  await page.keyboard.press('Enter')
  await expectButton(button, 'paused')
  await expectStill(page, 'while paused')
  await expect(button).toBeFocused()
  await page.keyboard.press('Space')
  await expectButton(button, 'playing')
  await expectDrawing(page)
})

test('it follows the mark on the page, whoever sets it', async ({ page }) => {
  await probe(page)
  await visit(page, PAGE)
  await expectDrawing(page)
  await page.evaluate(() => delete document.documentElement.dataset.effects)
  await expectStill(page, 'without the mark')
  await page.evaluate(() => (document.documentElement.dataset.effects = 'playing'))
  await expectDrawing(page)
})

test('it stops when it is off screen or the tab is hidden, and goes on afterwards', async ({ page }) => {
  await probe(page)
  await visit(page, PAGE)
  await expectDrawing(page)

  await page.evaluate(() => {
    document.body.style.paddingBottom = '300vh'
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
  })
  await expectStill(page, 'off screen')
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await expectDrawing(page)

  await page.evaluate(() => window.sparkle.hide(true))
  await expectStill(page, 'in a hidden tab')
  await page.evaluate(() => window.sparkle.hide(false))
  await expectDrawing(page)
})

test('the pointer shifts the dots sideways, and scrolling shifts them up or down', async ({
  page,
  isMobile,
}) => {
  // Several hundred single steps.
  test.slow()
  await page.clock.install()
  await probe(page)
  await visit(page, PAGE)
  await expectDrawing(page)
  await page.evaluate(() => {
    document.body.style.paddingBottom = '300vh'
    window.sparkle.watch(6)
  })
  await expectDrawing(page)
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)

  const STEPS = 12
  /** How far the dots move while something goes from 0 to 1 in steps, one picture after each. */
  const moved = async (axis: 'x' | 'y', go: (share: number) => Promise<unknown>, back: boolean) => {
    let sum = 0
    for (let step = 1; step <= STEPS; step++) {
      await go(back ? 1 - step / STEPS : step / STEPS)
      const before = await pictures(page)
      // Time for one picture, always the same, so that the slow drift is the same there and back.
      await page.clock.runFor(48)
      expect(await pictures(page), 'a picture after each step').toBeGreaterThan(before)
      sum += (await page.evaluate(() => window.sparkle.moved()))[axis]
    }
    return sum
  }
  /**
   * Going there pushes the dots one way and going back the other way. The dots also move by themselves, so
   * one round can be out by 2 pixels: the average of eight is within about 1 where nothing shifts them.
   */
  const expectShift = async (what: string, axis: 'x' | 'y', go: (share: number) => Promise<unknown>) => {
    await go(0)
    await page.clock.runFor(1000)
    const shifts: number[] = []
    for (let round = 0; round < 8; round++) {
      shifts.push((await moved(axis, go, false)) - (await moved(axis, go, true)))
    }
    const average = shifts.reduce((sum, one) => sum + one, 0) / shifts.length
    const text = `${what} shifts the dots, there minus back, in pixels: ${shifts.map((one) => one.toFixed(1))}`
    expect(Math.abs(average), text).toBeGreaterThan(1.2)
  }

  const box = await page.evaluate(() => {
    const { x, y, width, height } = (window.sparkle.gl!.canvas as HTMLCanvasElement).getBoundingClientRect()
    return { x, y, width, height }
  })
  // A phone has no pointer that hovers.
  if (!isMobile) {
    await expectShift('the pointer', 'x', (share) =>
      page.mouse.move(box.x + box.width * (0.1 + 0.8 * share), box.y + box.height / 2),
    )
  }
  await expectShift('scrolling', 'y', (share) =>
    page.evaluate(
      (top) =>
        new Promise<void>((resolve) => {
          if (Math.round(window.scrollY) === top) return resolve()
          window.addEventListener('scroll', () => resolve(), { once: true })
          window.scrollTo({ top, behavior: 'instant' })
        }),
      Math.round(((box.y + box.height) / 2) * share),
    ),
  )
})

test('pressed before the sparkle has loaded, the button keeps everything still', async ({ page }) => {
  const release = await holdLoad(page)
  await probe(page)
  await page.goto(PAGE, { waitUntil: 'commit' })
  const button = pauseButton(page)
  await expect(button).toBeVisible()
  await button.click()
  await expectButton(button, 'paused')
  release()
  await page.waitForLoadState('load')
  await frames(page, 60)
  // A single still picture may be there.
  await expectStill(page, 'after an early press')
  await expectEndless(page, [])

  await button.click()
  await expectButton(button, 'playing')
  await expectDrawing(page)
  await expectEndless(page, STYLED)
})

test('leaving the page ends it, and coming back starts it with a working button', async ({ page }) => {
  await probe(page)
  await visit(page, PAGE, { width: 1440, height: 900 })
  await expectDrawing(page)
  await page.getByRole('banner').getByRole('link', { name: 'Contact us' }).click()
  await expect(page).toHaveURL('/contact')
  await expect(page.locator('html')).not.toHaveAttribute('data-effects')
  await expectStill(page, 'on another page')

  await page.goBack()
  await expect(page).toHaveURL(PAGE)
  await expectDrawing(page)
  await expectButton(pauseButton(page), 'playing')
  await pauseButton(page).click()
  await expectButton(pauseButton(page), 'paused')
  await expectStill(page, 'while paused')
  await expectEndless(page, [])
})

test('a lost drawing context shows the still dots, and the sparkle comes back', async ({ page }) => {
  await probe(page)
  await visit(page, PAGE)
  await expectDrawing(page)
  await expectStillDots(page, false)
  const context = await page.evaluateHandle(() => window.sparkle.gl!.getExtension('WEBGL_lose_context')!)
  await context.evaluate((extension) => extension.loseContext())
  await expectStillDots(page, true)
  await context.evaluate((extension) => extension.restoreContext())
  await expectDrawing(page)
  await expectStillDots(page, false)
})

// A browser has room for about sixteen of them, and then takes the oldest one away.
test('leaving while the drawing script still loads gives the drawing context back', async ({ page }) => {
  const { promise: released, resolve: release } = Promise.withResolvers<void>()
  let asked = false
  await page.route('**/*.js*', async (route) => {
    const response = await route.fetch()
    if (/\bdraw(Arrays|Elements)/.test(await response.text())) {
      asked = true
      await released
    }
    await route.fulfill({ response })
  })
  await probe(page)
  await visit(page, PAGE, { width: 1440, height: 900 })
  await expect.poll(() => asked, 'the script is on its way').toBe(true)
  expect(await page.evaluate(() => window.sparkle.gl!.isContextLost())).toBe(false)
  await page.getByRole('banner').getByRole('link', { name: 'Contact us' }).click()
  await expect(page).toHaveURL('/contact')
  release()
  await expect
    .poll(() => page.evaluate(() => window.sparkle.gl!.isContextLost()), 'the context is given back')
    .toBe(true)
  expect(await pictures(page)).toBe(0)
})

test('a drawing context lost while paused comes back without starting to move', async ({ page }) => {
  await probe(page)
  await visit(page, PAGE)
  await expectDrawing(page)
  await pauseButton(page).click()
  await expectStill(page, 'while paused')
  const context = await page.evaluateHandle(() => window.sparkle.gl!.getExtension('WEBGL_lose_context')!)
  await context.evaluate((extension) => extension.loseContext())
  await expectStillDots(page, true)
  await context.evaluate((extension) => extension.restoreContext())
  await expect.poll(() => page.evaluate(() => window.sparkle.gl!.isContextLost())).toBe(false)
  await expectStill(page, 'after it came back')
  await pauseButton(page).click()
  await expectDrawing(page)
  await expectStillDots(page, false)
})

test('leaving while the graphics chip still compiles ends the wait, and coming back draws', async ({
  page,
}) => {
  await probe(page)
  await page.addInitScript(() => {
    const COMPLETION_STATUS = 0x91b1
    const gl = WebGL2RenderingContext.prototype
    const { getProgramParameter, getExtension } = gl
    const wait = { asked: 0, compiling: true }
    Object.assign(window, { compiler: wait })
    const native = getExtension as (this: WebGL2RenderingContext, name: string) => unknown
    gl.getExtension = function (this: WebGL2RenderingContext, name: string) {
      if (name === 'KHR_parallel_shader_compile') return { COMPLETION_STATUS_KHR: COMPLETION_STATUS }
      return native.call(this, name)
    } as typeof gl.getExtension
    gl.getProgramParameter = function (program, name) {
      if (name !== COMPLETION_STATUS) return getProgramParameter.call(this, program, name) as unknown
      wait.asked++
      return !wait.compiling
    }
  })
  const compiler = (compiling?: boolean) =>
    page.evaluate((compiling) => {
      const { compiler } = window as unknown as { compiler: { asked: number; compiling: boolean } }
      if (compiling !== undefined) compiler.compiling = compiling
      return compiler.asked
    }, compiling)

  await visit(page, PAGE, { width: 1440, height: 900 })
  await expect.poll(() => compiler(), 'it waits for the compiler').toBeGreaterThan(1)
  expect(await pictures(page)).toBe(0)
  await page.getByRole('banner').getByRole('link', { name: 'Contact us' }).click()
  await expect(page).toHaveURL('/contact')
  await expect
    .poll(async () => {
      const before = await compiler()
      await frames(page, 30)
      return (await compiler()) - before
    }, 'questions to the compiler in 30 frames on another page')
    .toBe(0)

  await compiler(false)
  await page.goBack()
  await expect(page).toHaveURL(PAGE)
  await expectDrawing(page)
})

test.describe('where the sparkle cannot be drawn, still dots take its place and the button works', () => {
  /** The page has no sparkle now, so this is also the button on a page without one. */
  async function expectTheRestWorks(page: Page) {
    await expectStillDots(page, true)
    await expectEndless(page, STYLED)
    await pauseButton(page).click()
    await expectButton(pauseButton(page), 'paused')
    await expectEndless(page, [])
    await pauseButton(page).click()
    await expectEndless(page, STYLED)
    await expectStillDots(page, true)
    expect(await pictures(page)).toBe(0)
  }

  test('without WebGL2', async ({ page }) => {
    await probe(page, { webgl: false })
    await visit(page, PAGE)
    await frames(page, 60)
    await expectTheRestWorks(page)
  })

  test('when its script does not arrive', async ({ page }) => {
    const scripts = await drawingScripts(page, 'fail')
    await probe(page)
    await visit(page, PAGE)
    await expect.poll(() => scripts.length, 'the drawing script was requested').toBeGreaterThan(0)
    await frames(page, 60)
    await expectTheRestWorks(page)
    // The browser itself reports the missing file. Nothing else may.
    const seen = errors.get(page)!
    errors.set(
      page,
      seen.filter((text) => !text.startsWith('Failed to load resource')),
    )
  })
})

test('less movement asked for while it runs: the still dots take over, and it can come back', async ({
  page,
}) => {
  await probe(page)
  await visit(page, PAGE)
  await expectDrawing(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expectStillDots(page, true)
  await expect(pauseButton(page)).toHaveCount(0)
  await expectStill(page, 'under reduced motion')
  await expectEndless(page, [])
  expect((await seen(page)).lit, 'lit pixels on the canvas').toBe(0)

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expectDrawing(page)
  await expectStillDots(page, false)
  await expectButton(pauseButton(page), 'playing')
})

test.describe('for visitors who asked for less movement', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('the still dots are shown, there is no button, and the sparkle is never loaded', async ({ page }) => {
    const scripts = await drawingScripts(page)
    await probe(page)
    await visit(page, PAGE)
    await expectStillDots(page, true)
    await frames(page, 60)
    expect(scripts, 'drawing scripts requested').toEqual([])
    expect(await page.evaluate(() => window.sparkle.gl === null)).toBe(true)
    expect((await seen(page)).lit, 'lit pixels on any canvas').toBe(0)
    expect(await pictures(page)).toBe(0)
    await expect(pauseButton(page)).toHaveCount(0)
    await expectEndless(page, [])
    await expectStillDots(page, true)
  })
})

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false })

  test('the still dots are shown, nothing moves for ever and no dead button is shown', async ({ page }) => {
    await page.goto(PAGE)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expectStillDots(page, true)
    await expectEndless(page, [])
    await expect(pauseButton(page)).toHaveCount(0)
  })
})
