import { test as base } from '@playwright/test'
import { deletePeople } from './people.ts'

/** Playwright's `test`, which also deletes the people a test made. Every account flow uses this one. */
export const test = base.extend<{ cleanUp: void }>({
  cleanUp: [
    async ({}, use) => {
      await use()
      await deletePeople()
    },
    { auto: true },
  ],
})
export { expect } from '@playwright/test'
