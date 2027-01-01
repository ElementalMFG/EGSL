import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AdminPage } from '@/components/shell/admin-frame'
import { assertReferencePage } from '@/lib/design/reference-page'
import { SECTIONS } from '../sections'

type Props = PageProps<'/design/admin/[section]'>

// The answer waits for the whole page, so that any other address is a 404 from the first time on.
export const ensureStatic = 'navigation'

export const generateStaticParams = () => SECTIONS.map(({ slug }) => ({ section: slug }))

async function titleOf({ params }: Props) {
  const { section } = await params
  return SECTIONS.find(({ slug }) => slug === section)?.title ?? notFound()
}

export const generateMetadata = async (props: Props): Promise<Metadata> => ({ title: await titleOf(props) })

export default async function AdminSectionPage(props: Props) {
  assertReferencePage()

  return (
    <AdminPage title={await titleOf(props)}>
      <p className="text-muted-foreground">A sample page of the admin area.</p>
    </AdminPage>
  )
}
