'use client'

import { useEffect, type RefObject } from 'react'

declare global {
  interface Window {
    earlyPress?: Element | null
  }
}

const REMEMBER =
  "document.addEventListener('click',function(e){var b=e.target.closest('header button');if(b&&!b.closest('[data-ready]'))window.earlyPress=b},true)"

/**
 * The header is on screen before its scripts have arrived, and a press on a button would be lost in that
 * time. This small inline script remembers the last one, until
 * `useEarlyPress` marks the button's menu as ready.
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

/** Once the buttons inside `area` work, repeats a press that came before they did. */
export function useEarlyPress(area: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const menu = area.current
    // From here on its presses are not remembered. The router runs this effect again when a visitor
    // comes back to a page, and must find no old press then.
    menu?.setAttribute('data-ready', '')
    const button = window.earlyPress
    if (!(button instanceof HTMLButtonElement) || !menu?.contains(button)) return
    window.earlyPress = null
    if (button.getAttribute('aria-expanded') !== 'true') button.click()
  }, [area])
}
