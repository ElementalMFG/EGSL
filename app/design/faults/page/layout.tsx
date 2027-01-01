import { SiteFrame } from '@/components/shell/site-frame'
import { assertReferencePage } from '@/lib/design/reference-page'
import { readPublicSettings } from '@/lib/settings/public-settings'

// As app/(site)/layout.tsx: error.tsx does not wrap the layout beside it, so the frame stays.
export const instant = false

export default async function FaultyPageLayout({ children }: LayoutProps<'/design/faults/page'>) {
  assertReferencePage()
  return <SiteFrame settings={await readPublicSettings()}>{children}</SiteFrame>
}
