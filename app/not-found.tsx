import type { Metadata } from 'next'
import Link from 'next/link'
import { MessageCard } from '@/components/blocks/message-card'
import { SiteFrame } from '@/components/shell/site-frame'
import { buttonVariants } from '@/components/ui/button'
import { readPublicSettings } from '@/lib/settings/public-settings'

export const metadata: Metadata = { title: 'Page not found' }

/** Every address that does not exist. It brings the public frame itself, because no layout has it here (R7). */
export default async function NotFound() {
  return (
    <SiteFrame settings={await readPublicSettings()}>
      <MessageCard
        title="Page not found"
        description="This page does not exist. It may have moved, or the address may be wrong."
      >
        <div className="flex flex-wrap justify-center gap-4">
          <Link href="/" className={buttonVariants({ size: 'lg' })}>
            Go to the home page
          </Link>
          <Link href="/contact" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Contact us
          </Link>
        </div>
      </MessageCard>
    </SiteFrame>
  )
}
