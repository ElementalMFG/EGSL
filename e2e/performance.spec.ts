import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test as base, type Browser, type Page, type TestInfo } from '@playwright/test'

// How fast the pages are for a visitor with a middling phone (T035; SC-005, SC-010, research R12). The project
// "speed" in playwright.config.ts runs this file alone, one test at a time: other work would be measured too.
//
// Not measured here:
// - A tap while the page still starts. It is answered by e2e/early-press.spec.ts, which does not time it.
// - Painting as heavy as on a real phone. Here one point of the screen is one pixel, and no graphics chip paints.
//   In the tests of the press and of the long tasks, the sparkle is not painted at all.

/** Slow 4G, as the developer tools of Chromium mean it. Every answer begins 562.5 ms late. */
const SLOW_4G = {
  offline: false,
  latency: 562.5,
  downloadThroughput: 1_440_000 / 8, // bytes a second: 1.44 megabits
  uploadThroughput: 675_000 / 8, // bytes a second: 0.675 megabits
}
/** The phone is this many times slower than a quick computer, which does `benchmark` in `QUICK` ms. */
const PHONE = 4
const QUICK = 8
/**
 * The smallest slowdown that still counts. A computer that needs less is itself more than twice as slow as the
 * quick one, and then shows how slow it is, not how slow the page is.
 */
const LEAST = 2
const SLOWEST = (PHONE * QUICK) / LEAST

const LIMITS = { content: 2500, shift: 0.1, answer: 200 }
const RUNS = 3
/** One answer depends on the moment more than the rest, so it gets more loads. */
const PRESSES = 7
const PATHS = ['/', '/contact', '/design/frame']
/** Here the sparkle runs. */
const SPARKLING = '/'

interface Script {
  /** The file, or nothing when the browser does not say. */
  source: string
  /** What called it. */
  by: string
  start: number
  length: number
}

interface Speed {
  /** When the largest part was painted, in milliseconds. Text that waits for its typeface does not count. */
  content: number
  /** All layout shifts added together, which is never less than the browser's own score. */
  shift: number
  /** The longest time from a press to the next picture, in milliseconds. */
  answer: number
  /** Every task of 50 ms or more. */
  longTasks: { start: number; length: number }[]
  /** The scripts of 5 ms or more in every frame that took 50 ms or more. */
  scripts: Script[]
}

declare global {
  interface Window {
    speed: Speed
  }
}

/** A fixed piece of work in the page's own thread, and how many milliseconds the best of ten times took. */
const benchmark = (page: Page) =>
  page.evaluate(() => {
    const times = Array.from({ length: 10 }, () => {
      const start = performance.now()
      const words = Array.from({ length: 20_000 }, (_, i) => String((i * 7919) % 20_011))
      const found = new Map(words.sort().map((word, i) => [word, { i, text: `${word}:${i}` }]))
      if (JSON.stringify([...found]).length < 20_000) throw new Error('the work was not done')
      return performance.now() - start
    })
    return Math.min(...times)
  })

/** `best`: the time of `benchmark` in the best moment of the computer. `slowdown`: how many times slower it is made. */
interface Computer {
  best: number
  slowdown: number
  /** Milliseconds that may still be spent on waiting for a better moment. */
  patience: number
}

const test = base.extend<object, { computer: Computer }>({
  computer: [
    async ({ browser }, use, { project: { outputDir } }) => {
      // A failed test gets a new worker, which takes over what this run has measured. Each run empties the folder.
      const file = join(outputDir, 'speed-of-this-computer.txt')
      const known = existsSync(file)
      let best = known ? Number(readFileSync(file, 'utf8')) : Infinity
      const page = await browser.newPage()
      // The best of many, over at least 3 seconds: a busy moment can only make it worse.
      for (let sample = 0; !known && sample < 15; sample++) {
        best = Math.min(best, await benchmark(page))
        await page.waitForTimeout(100)
      }
      // A busy computer gets half a minute more to show that it can do better.
      for (let sample = 0; best > SLOWEST && sample < 60; sample++) {
        await page.waitForTimeout(500)
        best = Math.min(best, await benchmark(page))
      }
      await page.close()
      if (best > SLOWEST) {
        throw new Error(
          `This computer is too slow or too busy to measure speed: its best time is ${best.toFixed(1)} ms, and ` +
            `above ${SLOWEST} ms no real slowdown is left.`,
        )
      }
      mkdirSync(outputDir, { recursive: true })
      writeFileSync(file, String(best))
      await use({ best, slowdown: Math.min(PHONE, (PHONE * QUICK) / best), patience: 60_000 })
    },
    { scope: 'worker', timeout: 120_000 },
  ],
})

test.describe.configure({ timeout: 300_000 })

test.beforeEach(({ computer: { slowdown } }, info) => {
  info.annotations.push({ type: 'slowdown', description: `processor ${slowdown.toFixed(2)} times slower` })
})

const median = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!

const list = (values: number[], digits = 0) => values.map((value) => value.toFixed(digits)).join(', ')

/** All measured values go into the report, also when all is well. */
function note(info: TestInfo, description: string) {
  info.annotations.push({ type: 'measured', description })
  return description
}

/** The middle one of the loads, in milliseconds. */
function expectMedian(info: TestInfo, key: 'content' | 'answer', runs: Speed[]) {
  const values = runs.map((run) => run[key])
  expect.soft(median(values), note(info, `${key}: ${list(values)}`)).toBeLessThan(LIMITS[key])
}

/** Every load: a jump does not depend on the computer, and a rare one is a fault too. */
function expectInPlace(info: TestInfo, runs: Speed[]) {
  const values = runs.map((run) => run.shift)
  expect.soft(Math.max(...values), note(info, `shift: ${list(values, 4)}`)).toBeLessThan(LIMITS.shift)
}

/** Someone who was never here before, with a slow processor. */
async function newVisitor(browser: Browser, computer: Computer) {
  const context = await browser.newContext()
  const page = await context.newPage()
  const devtools = await context.newCDPSession(page)
  // Not while the computer itself is much slower than it was: that would be added to the slowdown.
  while (computer.patience > 0 && (await benchmark(page)) > computer.best * 1.5) {
    await page.waitForTimeout(500)
    computer.patience -= 500
  }
  await devtools.send('Emulation.setCPUThrottlingRate', { rate: computer.slowdown })
  await page.addInitScript(() => {
    const speed: Speed = { content: 0, shift: 0, answer: 0, longTasks: [], scripts: [] }
    window.speed = speed
    const watch = (type: string, see: (entry: PerformanceEntry) => void, more: object = {}) =>
      new PerformanceObserver((list) => list.getEntries().forEach(see)).observe({
        type,
        buffered: true,
        ...more,
      })
    watch('largest-contentful-paint', (entry) => (speed.content = entry.startTime))
    watch('layout-shift', (entry) => (speed.shift += (entry as PerformanceEntry & { value: number }).value))
    watch('longtask', ({ startTime, duration }) =>
      speed.longTasks.push({ start: startTime, length: duration }),
    )
    watch('long-animation-frame', (entry) => {
      const { scripts } = entry as PerformanceEntry & {
        scripts: (PerformanceEntry & { sourceURL: string; invoker: string })[]
      }
      for (const { sourceURL, invoker, startTime, duration } of scripts) {
        speed.scripts.push({ source: sourceURL, by: invoker, start: startTime, length: duration })
      }
    })
    // "event" leaves out quick answers, but the first press is always in "first-input".
    const press = (entry: PerformanceEntry) => (speed.answer = Math.max(speed.answer, entry.duration))
    watch('event', press, { durationThreshold: 16 })
    watch('first-input', press)
  })
  return { page, devtools }
}

const speedOf = (page: Page) => page.evaluate(() => window.speed)

const frames = (page: Page, count: number) =>
  page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        const next = () => (count-- > 0 ? requestAnimationFrame(next) : resolve())
        next()
      }),
    count,
  )

/**
 * For the sparkle before the page loads: without a graphics chip the browser copies every picture through the
 * page's own thread, which is slowed down here. No device with a chip does that, so nothing is painted. What a
 * picture costs to paint is therefore not measured.
 */
const withoutPainting = (page: Page) =>
  page.addInitScript(() => {
    WebGL2RenderingContext.prototype.drawArrays = () => {}
    WebGL2RenderingContext.prototype.clear = () => {}
  })

const sparkle = (page: Page) => page.locator('canvas[data-drawn]')

/** How far each typeface file is that the page has asked for. */
const typefaces = (page: Page) =>
  page.evaluate(() => [...document.fonts].map(({ status }) => status).filter((one) => one !== 'unloaded'))

for (const path of PATHS) {
  test(`${path} arrives fast and in place on a slow phone`, async ({ browser, computer }, info) => {
    const runs: Speed[] = []
    for (let run = 0; run < RUNS; run++) {
      const { page, devtools } = await newVisitor(browser, computer)
      await devtools.send('Network.emulateNetworkConditions', SLOW_4G)
      await page.goto(path)
      if (path === SPARKLING) await sparkle(page).waitFor({ state: 'attached' })
      await frames(page, 30)
      await page.waitForFunction(() => window.speed.content > 0)
      runs.push(await speedOf(page))

      const answered = await page.evaluate(
        () => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).responseStart,
      )
      expect(answered, 'the network is slow').toBeGreaterThan(SLOW_4G.latency)
      await page.context().close()
    }
    expectMedian(info, 'content', runs)
    expectInPlace(info, runs)
  })

  test(`${path} answers a press on the menu button at once`, async ({ browser, computer }, info) => {
    const runs: Speed[] = []
    for (let run = 0; run < PRESSES; run++) {
      const { page } = await newVisitor(browser, computer)
      await withoutPainting(page)
      // The network has no part in the answer.
      await page.goto(path)
      if (path === SPARKLING) await sparkle(page).waitFor({ state: 'attached' })
      await frames(page, 30)
      await page.getByRole('button', { name: 'Menu', exact: true }).tap()
      await page.getByRole('dialog', { name: 'Menu' }).waitFor()
      await frames(page, 15)
      await page.waitForFunction(() => window.speed.answer > 0)
      runs.push(await speedOf(page))
      await page.context().close()
    }
    expectMedian(info, 'answer', runs)
  })

  for (const late of [true, false]) {
    const fault = late ? 'comes late' : 'is missing'
    test(`${path} stays readable and in place when the typeface ${fault}`, async ({
      browser,
      computer,
    }, info) => {
      const runs: Speed[] = []
      for (let run = 0; run < RUNS; run++) {
        const { page, devtools } = await newVisitor(browser, computer)
        await devtools.send('Network.emulateNetworkConditions', SLOW_4G)
        const arrival = Promise.withResolvers<void>()
        await page.route(/\.woff2/, async (route) => {
          if (!late) return route.abort()
          await arrival.promise
          await route.continue()
        })
        // The `load` event waits for the typeface.
        await page.goto(path, { waitUntil: 'domcontentloaded' })
        await frames(page, 30)
        // The words can be read while the typeface is not there.
        await page.waitForFunction(() => window.speed.content > 0)
        expect(await typefaces(page)).not.toContain('loaded')

        arrival.resolve()
        await expect.poll(() => typefaces(page)).toContain(late ? 'loaded' : 'error')
        await page.waitForLoadState()
        await frames(page, 30)
        runs.push(await speedOf(page))
        await page.context().close()
      }
      expectMedian(info, 'content', runs)
      expectInPlace(info, runs)
    })
  }
}

/** The script that took most of a long task, if any did. */
const causeOf = (task: Speed['longTasks'][number], scripts: Script[]) =>
  scripts
    .filter(({ start, length }) => start < task.start + task.length && start + length > task.start)
    .toSorted((a, b) => b.length - a.length)[0]

/**
 * The long tasks from the `load` event, which starts the sparkle, until it has run for 3 seconds; or in the
 * same time on a page where it is paused before and never starts.
 */
async function longTasks(browser: Browser, computer: Computer, paused?: { time: number }) {
  const { page } = await newVisitor(browser, computer)
  await withoutPainting(page)
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext as (...values: unknown[]) => unknown
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...values: unknown[]) {
      const start = performance.now()
      const context = getContext.apply(this, values)
      performance.measure('context', { start, end: performance.now() })
      return context
    } as typeof HTMLCanvasElement.prototype.getContext
    // The `load` event waits for this picture.
    new Image().src = '/held.png'
  })
  const arrival = Promise.withResolvers<void>()
  await page.route('/held.png', async (route) => {
    await arrival.promise
    await route.fulfill({ status: 204 })
  })
  await page.goto(SPARKLING, { waitUntil: 'commit' })
  const pause = page.getByRole('button', { name: 'Pause effects' })
  await pause.waitFor()
  if (paused) await pause.tap()
  await frames(page, 30)

  const start = await page.evaluate(() => performance.now())
  arrival.resolve()
  await page.waitForLoadState()
  if (paused) {
    await page.waitForTimeout(paused.time)
  } else {
    await sparkle(page).waitFor({ state: 'attached' })
    await page.waitForTimeout(3000)
  }
  await expect(sparkle(page), 'the sparkle runs only when it is not paused').toHaveCount(paused ? 0 : 1)
  const end = await page.evaluate(() => performance.now())
  // What a long frame was made of is told after it.
  await frames(page, 5)
  const { longTasks: all, scripts } = await speedOf(page)
  const { files, context } = await page.evaluate(() => ({
    files: performance.getEntriesByType('resource').map(({ name }) => name),
    context: performance.getEntriesByName('context').reduce((sum, { duration }) => sum + duration, 0),
  }))

  // The file with the shaders is the sparkle's own. Its first steps run from a timer that has no file, and no
  // other script on the page does that.
  const own: string[] = []
  for (const file of files.filter((name) => name.includes('.js'))) {
    if ((await (await page.request.get(file)).text()).includes('gl_PointSize')) own.push(file)
  }
  expect(own, 'the script of the sparkle is loaded only when it runs').toHaveLength(paused ? 0 : 1)
  await page.context().close()

  const tasks = all
    .filter((task) => task.start + task.length > start && task.start < end)
    .map((task) => {
      const cause = causeOf(task, scripts)
      const first = cause?.source === '' && cause.by.startsWith('TimerHandler')
      return {
        length: task.length,
        by: cause ? `${cause.source.split('/').at(-1)} ${cause.by.split('/').at(-1)}`.trim() : 'no script',
        sparkle: cause !== undefined && (first || own.includes(cause.source)),
        // Getting the drawing context is one call of the browser, which is judged by itself.
        rest: task.length - (first ? context : 0),
      }
    })
  return { tasks, context, time: end - start }
}

test('without painting, the script of the sparkle causes no long tasks but for getting its drawing context', async ({
  browser,
  computer,
}, info) => {
  const PAIRS = 5
  const playing: Awaited<ReturnType<typeof longTasks>>[] = []
  const paused: typeof playing = []
  // In turn, so that a busy moment of the computer meets both.
  for (let pair = 0; pair < PAIRS; pair++) {
    const one = await longTasks(browser, computer)
    playing.push(one)
    paused.push(await longTasks(browser, computer, one))
  }
  const tell = (loads: typeof playing) =>
    loads
      .map(({ tasks }) => tasks.map(({ length, by }) => `${length.toFixed(0)} by ${by}`).join(' + ') || '0')
      .join(', ')
  const text = note(info, `long tasks in ms, playing: ${tell(playing)}; paused: ${tell(paused)}`)
  const contexts = playing.map(({ context }) => context)
  const told = note(info, `getting the drawing context in ms: ${list(contexts)}`)

  const own = playing.flatMap(({ tasks }) => tasks).filter(({ sparkle, rest }) => sparkle && rest >= 50)
  expect.soft(own.length, `none comes from the sparkle; ${text}`).toBe(0)
  expect.soft(median(contexts), told).toBeLessThan(50)
  // What it causes without a script of its own, such as layout, comes in every load. One or two are chance.
  const count = (loads: typeof playing) => loads.flatMap(({ tasks }) => tasks).length
  expect.soft(count(playing) - count(paused), text).toBeLessThan(PAIRS / 2)
})
