import type { Metadata } from 'next'
import { failUnlessFixed } from '@/app/design/faults/fault'
import { assertReferencePage } from '@/lib/design/reference-page'

export const metadata: Metadata = { title: 'Failed frame' }

// The fault depends on a cookie, so the page waits for the visit.
export const instant = false

/** No error.tsx stands above this page, so its fault takes the whole frame with it (US4 scenario 3). */
export default async function FaultyFramePage() {
  assertReferencePage()
  await failUnlessFixed()

  return (
    <main tabIndex={-1} className="px-4 py-20 outline-none md:px-8 md:py-28">
      <h1 className="heading-gradient">It works again</h1>
    </main>
  )
}
