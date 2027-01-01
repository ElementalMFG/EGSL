import type { ReactNode } from 'react'
import Link from 'next/link'
import { cn } from 'cn'
import { Logo } from '@/components/blocks/logo'
import { OwnerTodo } from '@/components/blocks/owner-todo'
import { CallLink } from '@/components/shell/call-link'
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
 * 1280 pixels. 006 fills `accountSlot` and 011 `basketSlot`; an empty one draws nothing. Where the row has
 * no room for them (the account below 1024 pixels, the basket below 390) they stand in the phone menu.
 */
export function SiteHeader({
  nav,
  settings: result,
  accountSlot,
  accountInMenu = accountSlot,
  accountNote,
  basketSlot,
}: {
  nav: readonly NavEntry[]
  settings: PublicSettingsResult
  accountSlot?: ReactNode
  accountInMenu?: ReactNode
  accountNote?: ReactNode
  basketSlot?: ReactNode
}) {
  const settings = result.ok ? result.settings : null

  return (
    // Its row is measured by whole words, so words do not break here as they do on the page.
    <header className="header-surface group/header sticky top-0 z-40 wrap-normal print:hidden">
      <RememberEarlyPress />
      <div className="mx-auto flex h-(--header-height) max-w-[87.5rem] items-center justify-between gap-2 px-3 max-[360px]:gap-1 min-[390px]:px-4 md:gap-4 md:px-8 xl:gap-3 xl:max-[90rem]:gap-2 xl:max-[90rem]:px-4">
        {/* When the row is full, the name gives way first: it goes onto two lines. */}
        <Link href="/" className="flex min-h-11 items-center rounded-sm md:shrink-[99999]">
          <Logo name={settings?.name ?? CONFIRMED_NAME} />
          <span className="sr-only"> home</span>
        </Link>

        <DesktopNav nav={nav} className="hidden flex-initial xl:flex" />

        <div className="flex min-w-0 items-center gap-2 max-[360px]:gap-1 md:max-xl:gap-3 xl:max-[90rem]:gap-1.5">
          {settings?.phone && <CallLink phone={settings.phone} />}
          {settings && !settings.phone && (
            <OwnerTodo
              what="phone number"
              className="max-w-28 px-1 text-center text-xs text-balance md:max-xl:max-w-none md:max-xl:px-2 xl:w-min"
            />
          )}
          {basketSlot && <div className="hidden min-[390px]:flex">{basketSlot}</div>}
          {accountSlot && <div className="hidden items-center gap-1 lg:flex">{accountSlot}</div>}
          <Link
            href="/contact"
            className={cn(
              buttonVariants(),
              'text-sm font-bold max-md:px-3 xl:px-3 xl:max-[90rem]:px-2.5',
              // Only where wider text spacing leaves too little room do the words go onto two lines.
              'h-auto min-h-11 shrink py-1 text-center leading-tight whitespace-normal md:h-auto md:min-h-10',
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
          <MobileNav
            nav={nav}
            accountSlot={accountInMenu}
            basketSlot={basketSlot}
            className="-mr-2 group-has-[noscript>a]/header:hidden xl:hidden"
          />
        </div>
      </div>
      {accountNote && (
        <div className="pointer-events-none absolute inset-x-0 top-full mx-auto flex max-w-[87.5rem] justify-end px-3 pt-2 md:px-8">
          {accountNote}
        </div>
      )}
    </header>
  )
}
