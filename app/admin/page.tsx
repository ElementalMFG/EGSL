import type { Metadata } from 'next'
import Link from 'next/link'
import { UserSearchIcon, UsersIcon } from 'lucide-react'
import { LinkCard } from '@/components/blocks/link-card'
import { Notice } from '@/components/blocks/notice'
import { AdminPage } from '@/components/shell/admin-frame'
import { requireAdmin } from '@/lib/auth/access'
import { SAYS } from '@/lib/auth/form-state'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Dashboard' }
export const instant = false

/** The start of the admin area leads to what exists (FR-022). 007 and 016 add what happens today. */
export default async function DashboardPage() {
  const me = await requireAdmin()
  const supabase = await createServerSupabase()
  const { data: apps, error } = await supabase.from('admin_apps').select('factor_id').eq('user_id', me.id)
  if (error) throw new Error('Reading the code apps failed')

  return (
    <AdminPage title="Dashboard">
      {apps.length < 2 && (
        <Notice kind="warning" title={SAYS.oneApp}>
          <Link href="/admin/team">Add one on the Team page</Link>
        </Notice>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <LinkCard href="/admin/team" title="Team" icon={UsersIcon}>
          Who can open this area, your code apps, and new devices.
        </LinkCard>
        <LinkCard href="/admin/customers" title="Customers" icon={UserSearchIcon}>
          Find somebody who needs help with signing in.
        </LinkCard>
      </div>
    </AdminPage>
  )
}
