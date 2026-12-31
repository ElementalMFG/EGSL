import type { ReactNode } from 'react'
import Link from 'next/link'
import { cn } from 'cn'
import { PhoneIcon } from 'lucide-react'
import { PhoneLink } from '@/components/blocks/contact-links'
import { Wordmark } from '@/components/blocks/wordmark'
import { DesktopNav } from '@/components/shell/desktop-nav'
import { MobileNav } from '@/components/shell/mobile-nav'
import { RememberEarlyPress } from '@/components/shell/early-press'
import { FOOTER_MENU_ID } from '@/components/shell/site-footer'
import { buttonVariants } from '@/components/ui/button'
import type { NavEntry } from '@/lib/navigation/site-nav'
import { CONFIRMED_NAME } from '@/lib/settings/confirmed'
import type { PublicSettingsResult } from '@/lib/settings/public-settings'

/**
 * The public header (FR-002, FR-020). One row at every width; the sections fold into a menu below
 * 1280 pixels. 006 fills `accountSlot` and 011 `basketSlot`; an empty one draws nothing.
 */
export function SiteHeader({
  nav,
  settings: result,
  accountSlot,
  basketSlot,
}: {
  nav: readonly NavEntry[]
  settings: PublicSettingsResult
  accountSlot?: ReactNode
  basketSlot?: ReactNode
}) {
  const settings = result.ok ? result.settings : null

  return (
    <header className="header-surface group/header sticky top-0 z-40">
      <RememberEarlyPress />
      <div className="mx-auto flex h-(--header-height) max-w-7xl items-center gap-2 px-3 max-[360px]:gap-1 min-[390px]:px-4 md:gap-4 md:px-8">
        <Link href="/" className="flex h-11 shrink-0 items-center rounded-sm">
          <Wordmark
            alt={settings?.name ?? CONFIRMED_NAME}
            sizes="240px"
            className="hidden h-auto w-60 md:block"
          />
          <span className="font-heading heading-gradient text-2xl font-black md:hidden">EG</span>
          <span className="sr-only"> home</span>
        </Link>

        <DesktopNav nav={nav} className="hidden xl:ml-4 xl:flex" />

        <div className="ml-auto flex min-w-0 items-center gap-2 max-[360px]:gap-1 md:gap-4">
          {settings && (
            <PhoneLink
              phone={settings.phone}
              className="flex min-h-11 min-w-11 items-center justify-center gap-2 text-center text-sm font-medium md:text-base"
              todoClassName="px-1 text-center text-xs text-balance max-md:max-w-28 md:px-2 md:text-sm"
            >
              <PhoneIcon aria-hidden="true" className="text-brand size-5 min-[360px]:max-md:hidden" />
              {/* Below 360 pixels the row has room for the icon only, which keeps the number as its name. */}
              <span className="max-[360px]:sr-only">{settings.phone}</span>
            </PhoneLink>
          )}
          {accountSlot}
          {basketSlot}
          <Link
            href="/contact"
            className={cn(
              buttonVariants({ variant: 'outline' }),
              'max-md:px-3 max-md:text-sm',
              // Only where wider text spacing leaves too little room do the words go onto two lines.
              'max-[360px]:h-auto max-[360px]:min-h-11 max-[360px]:shrink max-[360px]:text-center max-[360px]:whitespace-normal',
            )}
          >
            Contact us
          </Link>
          {/* Without JavaScript the button could do nothing: this link takes its place. Browsers that
              run scripts see text here instead of a link, so the button stays. */}
          <noscript>
            <a
              href={`#${FOOTER_MENU_ID}`}
              className="text-brand flex h-11 items-center px-2 underline underline-offset-4 xl:hidden"
            >
              Menu
            </a>
          </noscript>
          <MobileNav nav={nav} className="-mr-2 group-has-[noscript>a]/header:hidden xl:hidden" />
        </div>
      </div>
    </header>
  )
}
