'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { cn } from 'cn'
import { CircleCheckIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NOTE_COOKIE, NOTES } from '@/lib/auth/note'
import type { ShownAccount } from '@/lib/auth/shown-account'

/**
 * Whose account it is, after a link opened it: a stranger can send a link to one of their own (research R14). Also says
 * that registering or a new password worked. Below the header, until it is closed or the person goes on; then it does
 * not come back. Its empty element is always there, or a screen reader would not say what comes into it.
 */
export function SignedInNote({ account }: { account: ShownAccount | null }) {
  const pathname = usePathname()
  const news = account?.note ? `${account.note} ${account.email}` : null
  const [seen, setSeen] = useState({ news, landedOn: pathname, closed: false })
  if (news !== seen.news) setSeen({ news, landedOn: pathname, closed: false })
  else if (news && !seen.closed && pathname !== seen.landedOn) setSeen({ ...seen, closed: true })

  // Or it would be there again when a page is loaded anew.
  useEffect(() => {
    if (seen.closed) document.cookie = `${NOTE_COOKIE}=; path=/; max-age=0; samesite=lax`
  }, [seen.closed])

  const note = !seen.closed && account?.note
  return (
    <div
      className={cn(
        note
          ? 'border-neon-green/30 bg-popover text-popover-foreground shadow-card pointer-events-auto flex min-w-0 items-center gap-1 rounded-md border-2 py-0.5 pl-4'
          : 'contents',
      )}
    >
      <div role="status" className="min-w-0 py-1 text-sm wrap-anywhere empty:absolute">
        {note && (
          <>
            {NOTES[note] && (
              <p className="text-success flex items-center gap-2 font-medium">
                <CircleCheckIcon aria-hidden="true" className="size-4 shrink-0" />
                {NOTES[note]}
              </p>
            )}
            <p>Signed in as {account.email}</p>
          </>
        )}
      </div>
      {note && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close"
          onClick={() => setSeen({ ...seen, closed: true })}
        >
          <XIcon aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}
