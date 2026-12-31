import { SiteFrame } from '@/components/shell/site-frame'
import { readPublicSettings } from '@/lib/settings/public-settings'

// As app/(site)/layout.tsx: error.tsx does not wrap the layout beside it, so the frame stays.
export const instant = false

export default async function FaultyPageLayout({ children }: LayoutProps<'/design/faults/page'>) {
  return <SiteFrame settings={await readPublicSettings()}>{children}</SiteFrame>
}
