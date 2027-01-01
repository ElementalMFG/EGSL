'use client'

import { useLayoutEffect, useRef, useTransition } from 'react'
import { RefreshCwIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

// What every message about a fault shares. Never show `error.message`: an error thrown in the browser keeps
// its own words there (US4 scenario 5).

/** The owner of a "Try again" that stands for the whole page or frame. A section has an id of its own. */
const WHOLE = 'whole'

/**
 * The press whose outcome is not there yet. It is kept out here because React builds the message anew when
 * the fault stays, and the focus falls to the page with the button that had it.
 */
let pressed: { owner: string; heading: HTMLElement | null } | null = null

/** Ends the press of this owner and moves the focus, unless the visitor has moved it elsewhere meanwhile. */
function settle(owner: string, place: (heading: HTMLElement | null) => HTMLElement | null) {
  if (pressed?.owner !== owner) return
  // Next.js keeps the last pages in the document, hidden, so the first <main> may not be the one shown.
  const shown = [...document.querySelectorAll('main')].find((main) => main.checkVisibility())
  const target = place(pressed.heading) ?? shown
  pressed = null
  if (!target || (document.activeElement && document.activeElement !== document.body)) return
  if (target.tabIndex < 0) target.tabIndex = -1
  target.focus({ preventScroll: true })
}

/** The visitor has left the section while it was trying, so its outcome takes no focus when they come back. */
export function forgetPress(owner: string) {
  if (pressed?.owner === owner) pressed = null
}

/** Loads what failed again from the server. Pass `retry`, not `reset`, which would only draw the same error. */
export function TryAgain({ retry, owner = WHOLE, size }: { retry: () => void; owner?: string; size?: 'lg' }) {
  const button = useRef<HTMLButtonElement>(null)
  const [trying, startTrying] = useTransition()

  useLayoutEffect(() => {
    settle(owner, () => button.current)
    return () => {
      // Gone, and no new message has come in its place: the page is back. A section says so with <Arrived>.
      if (owner === WHOLE) queueMicrotask(() => settle(owner, () => null))
    }
  }, [owner])

  return (
    <Button
      ref={button}
      size={size}
      // Not `disabled`, which would lose the focus.
      aria-busy={trying}
      onClick={(event) => {
        if (trying) return
        const heading = event.currentTarget.closest('section')?.querySelector<HTMLElement>('h2, h3, h4')
        pressed = { owner, heading: heading ?? null }
        startTrying(() => retry())
      }}
    >
      <RefreshCwIcon aria-hidden="true" /> {trying ? 'Trying again' : 'Try again'}
    </Button>
  )
}

/** Stands beside the contents of a section, in the same `<Suspense>`, so it comes with them and not before. */
export function Arrived({ owner }: { owner: string }) {
  useLayoutEffect(() => settle(owner, (heading) => heading), [owner])
  return null
}

/** The code that stands beside the whole error in the server's log. Errors in the browser have none. */
export function Reference({ error }: { error: unknown }) {
  if (!(error instanceof Error) || !('digest' in error) || typeof error.digest !== 'string') return null
  return <p className="text-muted-foreground">Reference: {error.digest}</p>
}
