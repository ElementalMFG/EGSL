import { expect, type Locator, type Page } from '@playwright/test'
import { settled, visit } from './visit'

/** Everything that opens over a page. Add each new kind here, as PAGES does for pages. */
export interface Overlay {
  name: string
  path: string
  /** For what exists only on a wide or only on a narrow screen. */
  size?: { width: number; height: number }
  trigger: (page: Page) => Locator
  find: (page: Page) => Locator
  /** A toast takes no focus and leaves the page usable; a drop-down leaves the page reachable. */
  kind: 'drop-down' | 'dialog' | 'list' | 'toast'
}

const WIDE = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }

const button = (name: string) => (page: Page) => page.getByRole('button', { name, exact: true })
const inHeader = (name: string) => (page: Page) => page.getByRole('banner').getByRole('button', { name })
const dropDown = (page: Page) => page.locator('[data-slot="navigation-menu-content"]')
const dialog = (name: string) => (page: Page) => page.getByRole('dialog', { name })

export const OVERLAYS: readonly Overlay[] = [
  {
    name: 'the header drop-down',
    path: '/design/frame',
    size: WIDE,
    trigger: inHeader('Services'),
    find: dropDown,
    kind: 'drop-down',
  },
  ...['/', '/contact', '/design/frame', '/design/sign-in'].map((path) => ({
    name: `the phone menu of ${path}`,
    path,
    size: PHONE,
    trigger: inHeader('Menu'),
    find: dialog('Menu'),
    kind: 'dialog' as const,
  })),
  {
    name: 'the folded admin menu',
    path: '/design/admin',
    size: PHONE,
    trigger: button('Menu'),
    find: dialog('Menu'),
    kind: 'dialog',
  },
  {
    name: 'the sample drop-down',
    path: '/design',
    trigger: button('Sample one'),
    find: dropDown,
    kind: 'drop-down',
  },
  {
    name: 'the dialog',
    path: '/design',
    trigger: button('Open dialog'),
    find: dialog('Sample dialog'),
    kind: 'dialog',
  },
  ...['right', 'left', 'bottom'].map((side) => ({
    name: `the ${side} sheet`,
    path: '/design',
    trigger: button(`Open ${side} sheet`),
    find: dialog('Sample sheet'),
    kind: 'dialog' as const,
  })),
  {
    name: 'the list of a select',
    path: '/design',
    trigger: (page) => page.getByRole('combobox', { name: 'List' }).first(),
    find: (page) => page.getByRole('listbox'),
    kind: 'list',
  },
  ...['success', 'info', 'warning', 'error', 'with an action'].map((type) => ({
    name: `the toast: ${type}`,
    path: '/design',
    trigger: button(`Show ${type}`),
    find: (page: Page) => page.locator('[data-slot="toast"]'),
    kind: 'toast' as const,
  })),
]

/** A toast closes by itself after five seconds, but never while the pointer rests on it. */
export async function hold(page: Page, { kind, find }: Overlay) {
  if (kind === 'toast') await find(page).hover()
}

/** Opens it from a freshly loaded page and waits until it stands still. It stays open. */
export async function openOverlay(page: Page, overlay: Overlay, at = overlay.size) {
  await visit(page, overlay.path, at)
  await overlay.trigger(page).click()
  await expect(overlay.find(page)).toBeVisible()
  await hold(page, overlay)
  await settled(page)
}
