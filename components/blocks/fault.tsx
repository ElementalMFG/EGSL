'use client'

import { RefreshCwIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

// What every message about a fault shares. Never show `error.message`: an error thrown in the browser keeps
// its own words there (US4 scenario 5).

/** Loads what failed again from the server. Pass `retry`, not `reset`, which would only draw the same error. */
export function TryAgain({ retry, size }: { retry: () => void; size?: 'lg' }) {
  return (
    <Button size={size} onClick={() => retry()}>
      <RefreshCwIcon aria-hidden="true" /> Try again
    </Button>
  )
}

/** The code that stands beside the whole error in the server's log. Errors in the browser have none. */
export function Reference({ error }: { error: unknown }) {
  if (!(error instanceof Error) || !('digest' in error) || typeof error.digest !== 'string') return null
  return <p className="text-muted-foreground">Reference: {error.digest}</p>
}
