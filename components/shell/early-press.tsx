'use client'

import { useEffect, type RefObject } from 'react'

declare global {
  interface Window {
    /** The words on the button: the button itself may be replaced before it works. */
    earlyPress?: string | null
  }
}

const REMEMBER =
  "document.addEventListener('click',function(e){var b=e.target.closest('header button');if(b&&!b.closest('[data-ready]'))window.earlyPress=b.textContent},true)"

/**
 * The header is on screen before its scripts have arrived, and a press on a button would be lost in that
 * time. This small inline script remembers the last one, until `useEarlyPress` marks the button's menu as
 * ready. It remembers the words, not the button: the server sends the wide menu twice (`WithPathname`), and
 * the second one can take the place of the first after the press.
 */
export function RememberEarlyPress() {
  return (
    <script
      // In the browser React must not run it again, or warn that it cannot (Next.js inline script guide).
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: REMEMBER }}
    />
  )
}

/** Once the buttons of `area` work (its own, or itself), repeats a press that came before they did. */
export function useEarlyPress(area: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const menu = area.current
    // From here on its presses are not remembered. The router runs this effect again when a visitor
    // comes back to a page, and must find no old press then.
    menu?.setAttribute('data-ready', '')
    const buttons = menu instanceof HTMLButtonElement ? [menu] : [...(menu?.querySelectorAll('button') ?? [])]
    const button = buttons.find((one) => one.textContent === window.earlyPress)
    if (!button) return
    window.earlyPress = null
    // This can run in the middle of the press, when React takes over the button because of it and then
    // answers the press itself. Afterwards it shows whether the menu is open.
    setTimeout(() => {
      if (button.getAttribute('aria-expanded') !== 'true') button.click()
    })
  }, [area])
}
