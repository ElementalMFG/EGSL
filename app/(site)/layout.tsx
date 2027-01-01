import { SiteFrame } from '@/components/shell/site-frame'
import { siteNav } from '@/lib/navigation/site-nav'
import { readPublicSettings } from '@/lib/settings/public-settings'

// The frame waits for the settings, whose short lifetime keeps them out of prefetched shells. It stays in
// place while a visitor moves between the pages inside it, so no navigation waits for the frame. The contact
// page waits for the settings itself.
export const instant = false

export default async function SiteLayout({ children }: LayoutProps<'/'>) {
  return (
    <SiteFrame nav={siteNav} settings={await readPublicSettings()}>
      {children}
    </SiteFrame>
  )
}
