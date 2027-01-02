'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { CircleCheckIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { type Note, NOTES } from '@/lib/auth/note'

/**
 * Whose account it is, after a link opened it: a stranger can send a link to one of their own (research R14). Also says
 * that registering or a new password worked. Below the header, over the page so that nothing jumps, until it is closed
 * or the person goes on.
 */
export function SignedInNote({ email, note }: { email: string; note: Note }) {
  const pathname = usePathname()
  const [landedOn] = useState(pathname)
  const [closed, setClosed] = useState(false)
  if (closed || pathname !== landedOn) return null
  return (
    <div className="border-neon-green/30 bg-popover text-popover-foreground shadow-card pointer-events-auto flex min-w-0 items-center gap-1 rounded-md border-2 py-0.5 pl-4">
      <div role="status" className="min-w-0 py-1 text-sm wrap-anywhere">
        {NOTES[note] && (
          <p className="text-success flex items-center gap-2 font-medium">
            <CircleCheckIcon aria-hidden="true" className="size-4 shrink-0" />
            {NOTES[note]}
          </p>
        )}
        <p>Signed in as {email}</p>
      </div>
      <Button variant="ghost" size="icon" aria-label="Close" onClick={() => setClosed(true)}>
        <XIcon aria-hidden="true" />
      </Button>
    </div>
  )
}
