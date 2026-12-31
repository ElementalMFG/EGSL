import type { Metadata } from 'next'
import { Suspense } from 'react'
import { failUnlessFixed } from '@/app/design/faults/fault'
import { SectionBoundary } from '@/components/blocks/section-boundary'
import { SectionHeading } from '@/components/blocks/section-heading'
import { SiteFrame } from '@/components/shell/site-frame'
import { Skeleton } from '@/components/ui/skeleton'
import { assertReferencePage } from '@/lib/design/reference-page'
import { readPublicSettings } from '@/lib/settings/public-settings'

export const metadata: Metadata = { title: 'Failed section' }

// The frame waits for the settings, as in app/(site)/layout.tsx.
export const instant = false

async function FaultyPart() {
  await failUnlessFixed()
  return <p>It works again</p>
}

/** One section that fails beside one that works (US4 scenario 4). */
export default async function FaultySectionPage() {
  assertReferencePage()

  return (
    <SiteFrame settings={await readPublicSettings()}>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-12 px-4 py-20 md:px-8 md:py-28">
        <h1 className="heading-gradient">Failed section</h1>
        <section aria-labelledby="failing" className="flex flex-col gap-6">
          <SectionHeading id="failing" title="Failing section" />
          <SectionBoundary title="This section cannot be shown right now">
            <Suspense fallback={<Skeleton className="h-36" />}>
              <FaultyPart />
            </Suspense>
          </SectionBoundary>
        </section>
        <section aria-labelledby="working">
          <SectionHeading
            id="working"
            title="Working section"
            description="A fault in the section above leaves this one alone."
          />
        </section>
      </div>
    </SiteFrame>
  )
}
