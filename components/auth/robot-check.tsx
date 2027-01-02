'use client'

import { useEffect, useRef, useState } from 'react'
import Script from 'next/script'
import type { FormState } from '@/lib/auth/form-state'
import { clientEnv } from '@/lib/env/client'

/** The part of Cloudflare's script that is used here. */
type Turnstile = {
  render(box: HTMLElement, options: Record<string, unknown>): string | undefined
  remove(id: string): void
}
const turnstile = () => (window as unknown as { turnstile?: Turnstile }).turnstile

/** Cloudflare's widget is never narrower than this, except in its small form. */
const WIDE = 300

/**
 * The check against robots, inside a form, once the server asks for it (FR-028, research R8). Cloudflare puts a hidden
 * field into the form, and shows something only when a person has to act. Nothing waits for it: without the field,
 * because scripts are off or Cloudflare does not answer, the form works and the server has stricter limits.
 */
export function RobotCheck({ state }: { state: FormState & { robotCheck?: boolean } }) {
  return state.robotCheck ? <Widget answer={state} /> : null
}

function Widget({ answer }: { answer: FormState }) {
  const box = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)

  // A new one after every answer, because each token counts once.
  useEffect(() => {
    const api = turnstile()
    if (!ready || !api || !box.current) return
    let id: string | undefined
    try {
      id = api.render(box.current, {
        sitekey: clientEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
        theme: 'dark',
        size: box.current.clientWidth < WIDE ? 'compact' : 'flexible',
        appearance: 'interaction-only',
        // It tries again by itself. True: nothing more to say about it.
        'error-callback': () => true,
      })
    } catch {
      // Then there is no check.
    }
    return () => {
      if (id) api.remove(id)
    }
  }, [ready, answer])

  return (
    <>
      <div ref={box} />
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
        // For a second check that comes while the script still loads: that one never hears onReady.
        onLoad={() => setReady(true)}
      />
    </>
  )
}
