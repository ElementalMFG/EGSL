import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test'

// How fast the pages are for a visitor with a middling phone (T035; SC-005, SC-010, research R12). The project
// "speed" in playwright.config.ts runs this file alone, one test at a time: other work would be measured too.

/** Slow 4G, as the developer tools of Chromium mean it. Every answer begins 562.5 ms late. */
const SLOW_4G = {
  offline: false,
  latency: 562.5,
  downloadThroughput: 1_440_000 / 8, // bytes a second: 1.44 megabits
  uploadThroughput: 675_000 / 8, // bytes a second: 0.675 megabits
}
/** The processor is this many times slower than a quick computer, which does `benchmark` in `QUICK` ms. */
const SLOWER = 4
const QUICK = 12

const LIMITS = { content: 2500, shift: 0.1, answer: 200 }
const RUNS = 3
const PATHS = ['/', '/contact', '/design/frame']
/** Here the sparkle runs. */
const SPARKLING = '/'

interface Speed {
  /** When the largest part was painted, in milliseconds. Text that waits for its typeface does not count. */
  content: number
  /** All layout shifts added together, which is never less than the browser's own score. */
  shift: number
  /** The longest time from a press to the next picture, in milliseconds. */
  answer: number
  /** Every task of 50 ms or more. */
  longTasks: { end: number; length: number }[]
}

declare global {
  interface Window {
    speed: Speed
  }
}

test.describe.configure({ timeout: 180_000 })

const median = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!

/** Checks the middle one of the runs. All of them go into the report, also when all is well. */
function expectMedian(info: TestInfo, key: keyof typeof LIMITS, runs: Speed[]) {
  const values = runs.map((run) => run[key])
  const text = `${key}: ${values.map((value) => value.toFixed(key === 'shift' ? 4 : 0)).join(', ')}`
  info.annotations.push({ type: 'measured', description: text })
  expect.soft(median(values), text).toBeLessThan(LIMITS[key])
}

/** A fixed piece of work in the page's own thread, and how many milliseconds it took. */
const benchmark = (page: Page) =>
  page.evaluate(() => {
    const times = Array.from({ length: 7 }, () => {
      const start = performance.now()
      const words = Array.from({ length: 20_000 }, (_, i) => String((i * 7919) % 20_011))
      const found = new Map(words.sort().map((word, i) => [word, { i, text: `${word}:${i}` }]))
      if (JSON.stringify([...found]).length < 20_000) throw new Error('the work was not done')
      return performance.now() - start
    })
    return times.sort((a, b) => a - b)[3]!
  })

/** Someone who was never here before, with a slow processor. */
async function newVisitor(browser: Browser) {
  const context = await browser.newContext()
  const page = await context.newPage()
  const devtools = await context.newCDPSession(page)
  // A computer that is slow or busy itself is slowed down less, so that the phone stays the same one.
  const rate = Math.min(SLOWER, Math.max(1, (SLOWER * QUICK) / (await benchmark(page))))
  await devtools.send('Emulation.setCPUThrottlingRate', { rate })
  await page.addInitScript(() => {
    const speed: Speed = { content: 0, shift: 0, answer: 0, longTasks: [] }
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
      speed.longTasks.push({ end: startTime + duration, length: duration }),
    )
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

const sparkle = (page: Page) => page.locator('canvas[data-drawn]')

/** How far each typeface file is that the page has asked for. */
const typefaces = (page: Page) =>
  page.evaluate(() => [...document.fonts].map(({ status }) => status).filter((one) => one !== 'unloaded'))

for (const path of PATHS) {
  test(`${path} is fast on a slow phone`, async ({ browser }, info) => {
    const runs: Speed[] = []
    for (let run = 0; run < RUNS; run++) {
      const { page, devtools } = await newVisitor(browser)
      await devtools.send('Network.emulateNetworkConditions', SLOW_4G)
      await page.goto(path)
      if (path === SPARKLING) await sparkle(page).waitFor({ state: 'attached' })
      await frames(page, 60)

      await page.getByRole('button', { name: 'Menu', exact: true }).tap()
      await page.getByRole('dialog', { name: 'Menu' }).waitFor()
      await frames(page, 30)
      await page.waitForFunction(() => window.speed.answer > 0 && window.speed.content > 0)
      runs.push(await speedOf(page))

      const answered = await page.evaluate(
        () => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).responseStart,
      )
      expect(answered, 'the network is slow').toBeGreaterThan(SLOW_4G.latency)
      await page.context().close()
    }
    expectMedian(info, 'content', runs)
    expectMedian(info, 'shift', runs)
    expectMedian(info, 'answer', runs)
  })

  for (const late of [true, false]) {
    const fault = late ? 'comes late' : 'is missing'
    test(`${path} stays readable and in place when the typeface ${fault}`, async ({ browser }, info) => {
      const runs: Speed[] = []
      for (let run = 0; run < RUNS; run++) {
        const { page, devtools } = await newVisitor(browser)
        await devtools.send('Network.emulateNetworkConditions', SLOW_4G)
        const arrival = Promise.withResolvers<void>()
        await page.route(/\.woff2/, async (route) => {
          if (!late) return route.abort()
          await arrival.promise
          await route.continue()
        })
        // The `load` event waits for the typeface.
        await page.goto(path, { waitUntil: 'domcontentloaded' })
        await frames(page, 60)
        // The words can be read while the typeface is not there.
        await page.waitForFunction(() => window.speed.content > 0)
        expect(await typefaces(page)).not.toContain('loaded')

        arrival.resolve()
        await expect.poll(() => typefaces(page)).toContain(late ? 'loaded' : 'error')
        await page.waitForLoadState()
        await frames(page, 60)
        runs.push(await speedOf(page))
        await page.context().close()
      }
      expectMedian(info, 'content', runs)
      expectMedian(info, 'shift', runs)
    })
  }
}

/**
 * The lengths of the long tasks from the `load` event, which starts the sparkle, until it has run for 3
 * seconds; or in the same time on a page where it is paused before and never starts.
 */
async function longTasks(browser: Browser, paused?: { time: number }) {
  const { page } = await newVisitor(browser)
  await page.addInitScript(() => {
    // A graphics chip draws beside the page. Without one the browser copies every picture through the page's
    // own thread, which is slowed down here. That is no work of the site, so nothing is painted.
    WebGL2RenderingContext.prototype.drawArrays = () => {}
    WebGL2RenderingContext.prototype.clear = () => {}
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
  const lengths = (await speedOf(page)).longTasks
    .filter((task) => task.end > start)
    .map((task) => Math.round(task.length))
  await page.context().close()
  return { lengths, time: end - start }
}

test('the sparkle adds no long tasks, its start included', async ({ browser }, info) => {
  const PAIRS = 5
  const playing: number[][] = []
  const paused: number[][] = []
  // In turn, so that a busy moment of the computer meets both.
  for (let pair = 0; pair < PAIRS; pair++) {
    const one = await longTasks(browser)
    playing.push(one.lengths)
    paused.push((await longTasks(browser, one)).lengths)
  }
  const list = (loads: number[][]) => loads.map((lengths) => lengths.join(' + ') || '0').join(', ')
  const text = `long tasks in ms, playing: ${list(playing)}; paused: ${list(paused)}`
  info.annotations.push({ type: 'measured', description: text })
  // A real cost comes back in every load. One or two tasks in all are chance.
  expect(playing.flat().length - paused.flat().length, text).toBeLessThan(PAIRS / 2)
})
