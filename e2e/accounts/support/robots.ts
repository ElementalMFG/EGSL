import { fileURLToPath } from 'node:url'
import type { BrowserContext, Locator, Page } from '@playwright/test'

// The robot check of Cloudflare (Turnstile) without Cloudflare: its script in the browser is replaced here, and its
// answer to our server in robots.mjs. With Cloudflare's published test keys, which belong to nobody.

export const ROBOT_KEYS = {
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
  TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
}
/** For the server of the flows: loads the stand-in for the answers. */
export const ROBOTS_NODE_OPTIONS = `--import=${fileURLToPath(new URL('./robots.mjs', import.meta.url))}`

/**
 * What comes of the check: a person, a robot, no answer to our server, or a script that never loads, as behind some
 * blockers.
 */
export type Robots = 'pass' | 'refuse' | 'hang' | 'blocked'

/** Every context of the flows gets this with `pass` (test.ts). Called again, the last one counts. */
export async function answerRobotCheck(context: BrowserContext, robots: Robots): Promise<void> {
  await context.route('https://challenges.cloudflare.com/**', (route) =>
    robots === 'blocked'
      ? route.abort()
      : route.fulfill({ contentType: 'text/javascript', body: `(${widgets})(${JSON.stringify(robots)})` }),
  )
}

/** The field that Cloudflare's script puts into the form of this button. It holds the token once that is there. */
export const robotCheck = (page: Page, button: string): Locator =>
  page
    .getByRole('main')
    .locator('form')
    .filter({ has: page.getByRole('button', { name: button, exact: true }) })
    .locator('input[name="cf-turnstile-response"]')

/** Runs in the page: what components/auth/robot-check.tsx uses of Cloudflare's script. */
function widgets(robots: string) {
  const boxes = new Map<string, HTMLElement>()
  const turnstile = {
    render(box: HTMLElement) {
      const words = document.createElement('p')
      words.textContent = 'Stand-in for the robot check'
      const input = document.createElement('input')
      input.type = 'hidden'
      input.name = 'cf-turnstile-response'
      box.append(words, input)
      // The token comes a little later, as from the real one.
      setTimeout(() => (input.value = `${robots}.${crypto.randomUUID()}`))
      const id = crypto.randomUUID()
      boxes.set(id, box)
      return id
    },
    remove: (id: string) => boxes.get(id)?.replaceChildren(),
  }
  Object.assign(window, { turnstile })
}
