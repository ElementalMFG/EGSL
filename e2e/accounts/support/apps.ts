import { setTimeout as sleep } from 'node:timers/promises'
import { totp } from './totp.ts'

const STEP_MS = 30_000
/** How long a code still has to be good for, so that it can be typed and sent. */
const TYPING_MS = 10_000

/** An authenticator app on the phone of a test. */
export type App = {
  secret: string
  /** A code this app has not given before: each one works once. Waits only after three in half a minute. */
  code(): Promise<string>
}

/** The service takes the code of the step before and of the next one too, so three can be had at any time. */
export function codeApp(secret: string): App {
  const given = new Set<number>()
  return {
    secret,
    code: async () => {
      for (;;) {
        const now = Date.now()
        const step = Math.floor(now / STEP_MS)
        const left = STEP_MS - (now % STEP_MS)
        // The one that ends first goes first.
        const free = [...(left > TYPING_MS ? [step - 1] : []), step, step + 1].find((one) => !given.has(one))
        if (free !== undefined) {
          given.add(free)
          return totp(secret, new Date(free * STEP_MS))
        }
        await sleep(left + 50)
      }
    },
  }
}

/** Six digits that none of these apps shows now or within the next minutes. */
export function wrongCode(...apps: App[]): string {
  const step = Math.floor(Date.now() / STEP_MS)
  const right = new Set(
    apps.flatMap(({ secret }) =>
      Array.from({ length: 12 }, (_, n) => totp(secret, new Date((step - 2 + n) * STEP_MS))),
    ),
  )
  for (let n = 0; ; n++) {
    const code = String(n).padStart(6, '0')
    if (!right.has(code)) return code
  }
}
