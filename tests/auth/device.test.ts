import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { describeDevice } from '@/lib/auth/device'

// 006 T015: what the new-device email and the Team page say. Only our own words, never the text sent.

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)'
const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

describe('describeDevice', () => {
  it.each([
    [`${WINDOWS} ${CHROME}`, 'Chrome on Windows'],
    [`${WINDOWS} ${CHROME} Edg/140.0.0.0`, 'Edge on Windows'],
    [`${WINDOWS} ${CHROME} OPR/120.0.0.0`, 'Opera on Windows'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox on Linux'],
    [`Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${CHROME}`, 'Chrome on ChromeOS'],
    [`${MAC} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15`, 'Safari on Mac'],
    [`${IPHONE} Version/18.0 Mobile/15E148 Safari/604.1`, 'Safari on iPhone'],
    [`${IPHONE} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`, 'Chrome on iPhone'],
    [`${IPHONE} FxiOS/140.0 Mobile/15E148 Safari/605.1.15`, 'Firefox on iPhone'],
    [`${IPHONE.replaceAll('iPhone', 'iPad')} EdgiOS/140.0 Mobile/15E148 Safari/605.1.15`, 'Edge on iPad'],
    [`${ANDROID} Chrome/140.0.0.0 Mobile Safari/537.36`, 'Chrome on Android'],
    [`${ANDROID} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`, 'Samsung Internet on Android'],
    [`${WINDOWS} Something/1.0`, 'Unknown browser on Windows'],
    ['Firefox/140.0', 'Firefox on an unknown system'],
    ['curl/8.0', 'Unknown browser'],
    ['', 'Unknown browser'],
    [null, 'Unknown browser'],
  ])('%s', (userAgent, words) => {
    expect(describeDevice(userAgent)).toBe(words)
  })

  it('reads only the start of a long header, so it takes no time', () => {
    const start = performance.now()
    expect(describeDevice('Version/'.repeat(50_000))).toBe('Unknown browser')
    expect(performance.now() - start).toBeLessThan(100)
    expect(describeDevice(`${' '.repeat(512)}Firefox/140.0`)).toBe('Unknown browser')
  })

  it('never repeats what was sent, and fits its column', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 100 }), (text) => {
        const words = describeDevice(`${WINDOWS} ${text} Chrome/140.0 <b>call 555</b>`)
        expect(words).toMatch(/^(Chrome|Edge|Opera|Firefox|Samsung Internet) on Windows$/)
      }),
    )
  })
})
