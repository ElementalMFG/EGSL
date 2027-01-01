import { GlobeIcon, LayersIcon, PanelLeftIcon, SwatchBookIcon } from 'lucide-react'
import { AdminFrame } from '@/components/shell/admin-frame'
import { assertReferencePage } from '@/lib/design/reference-page'
import { SECTIONS } from './sections'

const NAV = [
  { label: 'Reference', href: '/design', icon: SwatchBookIcon },
  { label: 'Admin frame', href: '/design/admin', icon: PanelLeftIcon },
  { label: 'Public frame', href: '/design/frame', icon: GlobeIcon },
  ...SECTIONS.map(({ slug, title }) => ({ label: title, href: `/design/admin/${slug}`, icon: LayersIcon })),
]

/** The admin frame stands in the layout, as it will for the real admin pages, so the menu stays between them. */
export default function AdminSampleLayout({ children }: LayoutProps<'/design/admin'>) {
  // Here too, or the menu would be sent along with the "not found" of its pages.
  assertReferencePage()

  return <AdminFrame nav={NAV}>{children}</AdminFrame>
}
