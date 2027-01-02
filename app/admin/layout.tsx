import type { Metadata } from 'next'
import { LayoutDashboardIcon, UserSearchIcon, UsersIcon } from 'lucide-react'
import { WaitForPage } from '@/components/admin/waiting'
import { AdminFrame } from '@/components/shell/admin-frame'
import { requireAdmin } from '@/lib/auth/access'

export const metadata: Metadata = { robots: { index: false } }

// Nothing of the admin area is there before it is known who asks.
export const instant = false

/** Only what exists. 007 and 016 add their entries. */
const NAV = [
  { label: 'Dashboard', href: '/admin', icon: LayoutDashboardIcon },
  { label: 'Customers', href: '/admin/customers', icon: UserSearchIcon },
  { label: 'Team', href: '/admin/team', icon: UsersIcon },
]

/** The layout stays between pages and is not asked again, so each page asks for itself too. */
export default async function AdminLayout({ children }: LayoutProps<'/admin'>) {
  await requireAdmin()
  return (
    <AdminFrame nav={NAV} signOut>
      <WaitForPage>{children}</WaitForPage>
    </AdminFrame>
  )
}
