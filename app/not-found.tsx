import type { Metadata } from 'next'
import Link from 'next/link'
import { MessageCard } from '@/components/blocks/message-card'
import { AskedAccount, AskedInMenu, AskedInRow, AskedNote } from '@/components/auth/asked-account'
import { SiteFrame } from '@/components/shell/site-frame'
import { buttonVariants } from '@/components/ui/button'
import { readPublicSettings } from '@/lib/settings/public-settings'

export const metadata: Metadata = { title: 'Page not found' }

/**
 * Every address that does not exist. It brings the public frame itself, because no layout has it here (R7). It is built
 * once: made for each visit, it would name the address that proxy.ts puts in place of a hidden one (R5). So the
 * browser asks whose account the header shows.
 */
export default async function NotFound() {
  return (
    <AskedAccount>
      <SiteFrame
        settings={await readPublicSettings()}
        accountSlot={<AskedInRow />}
        accountInMenu={<AskedInMenu />}
        accountNote={<AskedNote />}
      >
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
    </AskedAccount>
  )
}
