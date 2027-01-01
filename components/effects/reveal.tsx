'use client'

import { useCallback, useRef, useState, type ReactNode } from 'react'
import { cn } from 'cn'

/**
 * A list whose children rise in turn the first time it is seen, and then stay (the `reveal` class). The
 * server sends them visible, and only a list that is still below the screen is hidden, by this script.
 */
export function Reveal({
  as: List = 'div',
  className,
  children,
}: {
  as?: 'ul' | 'ol' | 'div'
  className?: string
  children: ReactNode
}) {
  const [mark, setMark] = useState<'waiting' | 'shown'>()
  // Outlives a visit: Next.js keeps a page that is left, and this starts again when the visitor comes back.
  const seen = useRef(false)

  const watch = useCallback((list: HTMLElement | null) => {
    // Without the mark: the browser would play the animation of 'shown' once more.
    if (seen.current) return setMark(undefined)
    if (!list || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observer = new IntersectionObserver((entries) => {
      const last = entries.at(-1)
      if (!last) return
      if (!last.isIntersecting && last.boundingClientRect.top > 0) return setMark('waiting')
      // Seen, or already above the screen. A list that never waited needs no mark.
      seen.current = true
      setMark((before) => before && 'shown')
      observer.disconnect()
    })
    observer.observe(list)
    return () => observer.disconnect()
  }, [])

  return (
    <List ref={watch} data-reveal={mark} className={cn('reveal', className)}>
      {children}
    </List>
  )
}
