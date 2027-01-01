'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { PauseIcon, PlayIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

const lessMovement = () => window.matchMedia('(prefers-reduced-motion: reduce)')

function watchPreference(changed: () => void) {
  const preference = lessMovement()
  preference.addEventListener('change', changed)
  return () => preference.removeEventListener('change', changed)
}

/**
 * The pause button for everything on the page that moves for ever (WCAG 2.2.2), at the lower right of the
 * nearest positioned parent. Such movement runs only while `<html data-effects="playing">` is set, and only
 * this part sets it. A page with endless movement has exactly one.
 */
export function PauseEffects() {
  // The server cannot know, and answers "less": without scripts nothing moves and there is no dead button.
  const still = useSyncExternalStore(
    watchPreference,
    () => lessMovement().matches,
    () => true,
  )
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (still || paused) return
    const page = document.documentElement
    page.dataset.effects = 'playing'
    return () => {
      delete page.dataset.effects
    }
  }, [still, paused])

  if (still) return null
  const Icon = paused ? PlayIcon : PauseIcon
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={paused ? 'Play effects' : 'Pause effects'}
      onClick={() => setPaused(!paused)}
      className="bg-background border-input text-muted-foreground hover:border-brand hover:bg-background hover:text-brand absolute right-4 bottom-4 z-10 rounded-full border md:right-6 md:bottom-6 md:size-11"
    >
      <Icon aria-hidden="true" className="size-4" />
    </Button>
  )
}
