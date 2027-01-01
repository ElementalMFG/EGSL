'use client'

import { useEffect, useState, type FocusEvent, type MouseEvent } from 'react'

/**
 * The state of a menu that is folded behind a button on narrow screens. It closes when the window reaches
 * `wide`, a media query: the button is hidden there, so nobody could close it. It also closes when the visitor
 * goes back or forward, or it would lie over another page: the frame around it stays.
 */
export function useFoldedMenu(wide: string) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const query = window.matchMedia(wide)
    const close = () => setOpen(false)
    query.addEventListener('change', close)
    window.addEventListener('popstate', close)
    return () => {
      query.removeEventListener('change', close)
      window.removeEventListener('popstate', close)
    }
  }, [wide])

  /** For `onClick` around the contents: a link leads away, but a button may have opened something in the menu. */
  const closeAfterLink = ({ target }: MouseEvent) => {
    if (target instanceof Element && target.closest('a')) setOpen(false)
  }

  return { open, setOpen, closeAfterLink }
}

/**
 * For `onFocus` around a list that scrolls: brings an entry reached with the keyboard wholly into view. Firefox
 * leaves one that shows in part where it is. Not for the pointer, where the list would move under it.
 */
export function showFocused({ target }: FocusEvent) {
  if (target.matches(':focus-visible')) target.scrollIntoView({ block: 'nearest' })
}
