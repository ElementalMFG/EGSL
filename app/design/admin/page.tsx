import type { Metadata } from 'next'
import {
  BoxIcon,
  CalendarIcon,
  GlobeIcon,
  PanelLeftIcon,
  SwatchBookIcon,
  TrendingUpIcon,
  UsersIcon,
} from 'lucide-react'
import { ResponsiveTable } from '@/components/blocks/responsive-table'
import { StatTile } from '@/components/blocks/stat-tile'
import { AdminFrame } from '@/components/shell/admin-frame'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { assertReferencePage } from '@/lib/design/reference-page'

export const metadata: Metadata = { title: 'Admin frame' }

const NAV = [
  { label: 'Reference', href: '/design', icon: SwatchBookIcon },
  { label: 'Admin frame', href: '/design/admin', icon: PanelLeftIcon },
  { label: 'Public frame', href: '/design/frame', icon: GlobeIcon },
]

const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'state', label: 'State' },
  { key: 'count', label: 'Count' },
  { key: 'note', label: 'Note' },
]

const ROWS = [
  { id: 'one', name: 'Sample row one', state: 'Ready', count: 12, note: 'A short note' },
  {
    id: 'two',
    name: 'Sample row two',
    state: 'Waiting',
    count: 3,
    note: 'A longer note, which runs over more than one line on a phone',
  },
  { id: 'three', name: 'Sample row three', state: 'Ready', count: 48, note: 'One more short note' },
].map((row) => ({ ...row, state: <Badge variant="secondary">{row.state}</Badge> }))

/** The admin frame with sample contents. No admin page exists before the sign-in of 006 (FR-016). */
export default function AdminFramePage() {
  assertReferencePage()

  return (
    <AdminFrame title="Sample admin page" nav={NAV} actions={<Button>Sample action</Button>}>
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <StatTile label="Sample in green" value="12" icon={CalendarIcon} />
        <StatTile label="Sample in cyan" value="34" icon={UsersIcon} accent="cyan" />
        <StatTile label="Sample in purple" value="56" icon={BoxIcon} accent="purple" />
        <StatTile label="Sample in orange" value="78" icon={TrendingUpIcon} accent="orange" />
      </div>
      <Tabs defaultValue="table">
        <TabsList aria-label="Sample tabs">
          <TabsTrigger value="table">Table</TabsTrigger>
          <TabsTrigger value="text">Text</TabsTrigger>
        </TabsList>
        <TabsContent value="table">
          <ResponsiveTable caption="Sample table" columns={COLUMNS} rows={ROWS} />
        </TabsContent>
        <TabsContent value="text">A sample panel with text only.</TabsContent>
      </Tabs>
    </AdminFrame>
  )
}
