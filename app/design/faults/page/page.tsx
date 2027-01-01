import type { Metadata } from 'next'
import { failUnlessFixed } from '@/app/design/faults/fault'
import { assertReferencePage } from '@/lib/design/reference-page'

export const metadata: Metadata = { title: 'Failed page' }

// The fault depends on a cookie, so the page waits for the visit.
export const instant = false

/** A page that fails inside the public frame (US4 scenario 2). */
export default async function FaultyPage() {
  assertReferencePage()
  await failUnlessFixed()

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-20 md:px-8 md:py-28">
      <h1 className="heading-gradient">It works again</h1>
    </div>
  )
}
