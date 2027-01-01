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

type Options = Record<string, unknown>
type Widget = { box: HTMLElement; input: HTMLInputElement; options: Options }

/** Runs in the page: the part of Cloudflare's script that a form can use, drawn by itself or by call. */
function widgets(robots: string) {
  const all = new Map<string, Widget>()
  const query = new URL((document.currentScript as HTMLScriptElement).src).searchParams
  const call = (given: unknown, ...values: unknown[]) => {
    const work = typeof given === 'string' ? (window as unknown as Options)[given] : given
    if (typeof work === 'function') (work as (...values: unknown[]) => void)(...values)
  }
  const find = (id?: string) => (id ? all.get(id) : all.values().next().value)
  const solve = ({ input, options }: Widget) => {
    input.value = `${robots}.${crypto.randomUUID()}`
    call(options.callback, input.value)
  }

  const api = {
    ready: (work: () => void) => work(),
    render(place: string | HTMLElement, options: Options = {}) {
      const box = typeof place === 'string' ? document.querySelector<HTMLElement>(place) : place
      if (!box) return undefined
      const id = `cf-chl-widget-${all.size}`
      const input = document.createElement('input')
      input.type = 'hidden'
      input.name = String(options['response-field-name'] ?? 'cf-turnstile-response')
      const words = document.createElement('p')
      words.textContent = 'Stand-in for the robot check'
      box.append(words)
      if (options['response-field'] !== false) box.append(input)
      const widget = { box, input, options }
      all.set(id, widget)
      setTimeout(() => solve(widget))
      return id
    },
    reset(id?: string) {
      const widget = find(id)
      if (!widget) return
      widget.input.value = ''
      setTimeout(() => solve(widget))
    },
    remove(id: string) {
      all.get(id)?.box.replaceChildren()
      all.delete(id)
    },
    getResponse: (id?: string) => find(id)?.input.value,
    isExpired: () => false,
    execute: () => {},
  }
  Object.assign(window, { turnstile: api })

  const drawAll = () => {
    for (const box of document.querySelectorAll<HTMLElement>('.cf-turnstile')) {
      if (box.childElementCount > 0) continue
      const { callback, responseFieldName, responseField } = box.dataset
      api.render(box, {
        callback,
        ...(responseFieldName ? { 'response-field-name': responseFieldName } : {}),
        ...(responseField === 'false' ? { 'response-field': false } : {}),
      })
    }
  }
  if (query.get('render') !== 'explicit') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', drawAll)
    else drawAll()
  }
  call(query.get('onload'))
}
