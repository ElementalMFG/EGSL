import type { Metadata } from 'next'
import Link from 'next/link'
import { AdminWaiting } from '@/components/admin/waiting'
import { AdminPage } from '@/components/shell/admin-frame'
import { buttonVariants } from '@/components/ui/button'
import { assertReferencePage } from '@/lib/design/reference-page'

export const metadata: Metadata = { title: 'Waiting admin page' }

/** What stands in the admin frame while a page is on its way (006 FR-022). */
export default function WaitingAdminPage() {
  assertReferencePage()
  return (
    <AdminPage
      title="Sample waiting page"
      actions={
        <Link href="/design/admin" className={buttonVariants({ variant: 'outline' })}>
          Sample admin page
        </Link>
      }
    >
      <AdminWaiting />
    </AdminPage>
  )
}
