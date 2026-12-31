import type { Metadata } from 'next'
import { Badge } from '@/components/ui/badge'
import { SiteFrame } from '@/components/shell/site-frame'
import { assertReferencePage } from '@/lib/design/reference-page'
import { sampleNav } from '@/lib/navigation/site-nav'
import { readPublicSettings } from '@/lib/settings/public-settings'

export const metadata: Metadata = { title: 'Public frame' }

// The frame waits for the settings, as in app/(site)/layout.tsx.
export const instant = false

/** The public frame with the menu filled: most of these sections have no page yet (FR-010). */
export default async function FramePage() {
  assertReferencePage()

  return (
    <SiteFrame nav={sampleNav} settings={await readPublicSettings()}>
      <div className="section-glow -mt-(--header-height)">
        <div className="mx-auto flex max-w-5xl flex-col items-start gap-6 px-4 pt-36 pb-28 md:px-8 md:pt-48">
          <Badge variant="outline">Sample menu only</Badge>
          <h1 className="heading-gradient">Public frame</h1>
          <p className="text-muted-foreground max-w-prose text-lg">
            The header, menu and footer of every public page, with sample sections. Most of their pages do not
            exist yet.
          </p>
        </div>
      </div>
    </SiteFrame>
  )
}
