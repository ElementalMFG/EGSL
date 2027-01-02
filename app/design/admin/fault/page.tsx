import type { Metadata } from 'next'
import { failUnlessFixed } from '@/app/design/faults/fault'
import { AdminPage } from '@/components/shell/admin-frame'
import { assertReferencePage } from '@/lib/design/reference-page'

export const metadata: Metadata = { title: 'Failed admin page' }

// The fault depends on a cookie, so the page waits for the visit.
export const instant = false

/** A page that fails inside the admin frame (006 FR-022). */
export default async function FaultyAdminPage() {
  assertReferencePage()
  await failUnlessFixed()

  return <AdminPage title="It works again">Sample contents</AdminPage>
}
