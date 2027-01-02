import type { Page } from '@playwright/test'
import { main } from './pages.ts'

/** Where the form of this button goes, and what the page put into it: all that a browser without scripts sends. */
export const readForm = (page: Page, button: string) =>
  main(page)
    .locator('form')
    .filter({ has: page.getByRole('button', { name: button, exact: true }) })
    .evaluate((element, name) => {
      const { action, elements } = element as HTMLFormElement
      const fields = Array.from(elements).flatMap((part) => {
        if (part instanceof HTMLInputElement) return part.type === 'checkbox' ? [] : [[part.name, part.value]]
        const chosen = part instanceof HTMLButtonElement && part.textContent?.trim() === name && part.name
        return chosen ? [[part.name, part.value]] : []
      })
      return { action, fields: Object.fromEntries(fields) as Record<string, string> }
    }, button)
