import type { Metadata } from 'next'
import { SiteFrame } from '@/components/shell/site-frame'
import { assertReferencePage } from '@/lib/design/reference-page'
import { readPublicSettings } from '@/lib/settings/public-settings'

export const metadata: Metadata = { title: 'Endless movement' }

// The frame waits for the settings, as in app/(site)/layout.tsx.
export const instant = false

/** Everything that moves for ever, with its pause button. Empty until T051 adds the sparkle. */
export default async function SparklePage() {
  assertReferencePage()

  return (
    <SiteFrame settings={await readPublicSettings()}>
      <div className="mx-auto flex w-full max-w-5xl flex-col items-start gap-6 px-4 py-20 md:px-8 md:py-28">
        <h1 className="heading-gradient">Endless movement</h1>
        <p className="text-muted-foreground max-w-prose text-lg">The samples are not built yet.</p>
      </div>
    </SiteFrame>
  )
}
