'use client'

import { redirect } from 'next/navigation'

/**
 * Leads to another page in place of this one. `redirect()` in a page answers 200, because the frame is on its way
 * already, and then only a script moves on: without scripts the page would stay blank. `to` is an address of ours.
 */
export function LeadOn({ to }: { to: string }) {
  if (typeof window !== 'undefined') redirect(to)
  return (
    <noscript>
      <meta httpEquiv="refresh" content={`0;url=${to}`} />
      <p className="p-8 text-center">
        <a href={to} className="text-brand underline underline-offset-4">
          Go on
        </a>
      </p>
    </noscript>
  )
}
