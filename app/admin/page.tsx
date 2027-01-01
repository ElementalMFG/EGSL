import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRightIcon, UsersIcon } from 'lucide-react'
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
        <Link href="/admin/team" className="card-glow flex items-start gap-4 rounded-md p-6">
          <UsersIcon aria-hidden="true" className="text-brand mt-1 size-7 shrink-0" />
          <span className="flex flex-1 flex-col gap-1">
            <span className="text-xl font-bold">Team</span>
            <span className="text-muted-foreground">
              Who can open this area, your code apps, and new devices.
            </span>
          </span>
          <ArrowRightIcon aria-hidden="true" className="text-brand mt-1 size-5 shrink-0" />
        </Link>
      </div>
    </AdminPage>
  )
}
