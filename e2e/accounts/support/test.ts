import { randomInt } from 'node:crypto'
import { test as base, type BrowserContextOptions, type Page } from '@playwright/test'
import { deletePeople } from './people.ts'
import { answerRobotCheck } from './robots.ts'

/** Limits count per visitor, and a visitor is an address. All of them lie in TEST_NETWORK (stack.ts). */
export const newAddress = () => `198.${randomInt(18, 20)}.${randomInt(256)}.${randomInt(1, 255)}`

type Visitor = BrowserContextOptions & {
  /** Somebody else's network, when left out. */
  address?: string
}

/**
 * Playwright's `test`. Every test is a visitor of its own, and the people it made are deleted afterwards. Every
 * account flow uses this one. `newVisitor` opens another browser. None of them reaches Cloudflare (robots.ts).
 */
export const test = base.extend<{
  address: string
  newVisitor: (options?: Visitor) => Promise<Page>
  cleanUp: void
}>({
  address: async ({}, provide) => provide(newAddress()),
  extraHTTPHeaders: async ({ address }, provide) => provide({ 'x-forwarded-for': address }),
  context: async ({ context }, provide) => {
    await answerRobotCheck(context, 'pass')
    await provide(context)
  },
  newVisitor: async ({ browser }, provide) => {
    const pages: Page[] = []
    await provide(async ({ address = newAddress(), ...options } = {}) => {
      const context = await browser.newContext({
        ...options,
        extraHTTPHeaders: { 'x-forwarded-for': address },
      })
      await answerRobotCheck(context, 'pass')
      const page = await context.newPage()
      pages.push(page)
      return page
    })
    for (const page of pages) await page.context().close()
  },
  cleanUp: [
    async ({}, use) => {
      await use()
      await deletePeople()
    },
    { auto: true },
  ],
})
export { expect } from '@playwright/test'
