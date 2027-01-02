import type { CSSProperties, ReactNode } from 'react'
import { SiteFooter } from '@/components/shell/site-footer'
import { SiteHeader } from '@/components/shell/site-header'
import { SkipLink } from '@/components/shell/skip-link'
import { siteNav, type NavEntry } from '@/lib/navigation/site-nav'
import type { PublicSettingsResult } from '@/lib/settings/public-settings'

/** The frame of every public page, with the haze behind it. Pages inside it render no `<main>` and exactly one `<h1>`. */
export function SiteFrame({
  nav = siteNav,
  settings,
  accountSlot,
  accountInMenu,
  accountNote,
  basketSlot,
  children,
}: {
  nav?: readonly NavEntry[]
  settings: PublicSettingsResult
  /** What 006 and 011 put into the header (FR-020). */
  accountSlot?: ReactNode
  /** The account in the phone menu, where it can be a plain list. Left out, it is the same as in the row. */
  accountInMenu?: ReactNode
  /** A line just below the header. */
  accountNote?: ReactNode
  basketSlot?: ReactNode
  children: ReactNode
}) {
  // Every section of the menu is a block of the footer, beside the name, the single pages and the profiles.
  const blocks = nav.filter((entry) => entry.children).length + 3

  return (
    <>
      <SkipLink />
      <div aria-hidden="true" className="haze pointer-events-none absolute inset-0 -z-10" />
      <SiteHeader
        nav={nav}
        settings={settings}
        accountSlot={accountSlot}
        accountInMenu={accountInMenu}
        basketSlot={basketSlot}
      />
      {accountNote && (
        // Above the page with a space of its own. On a wide screen it floats over the empty corner below the header.
        <div className="pointer-events-none mx-auto flex w-full max-w-[87.5rem] justify-end px-3 *:mt-2 md:px-8 lg:sticky lg:top-(--header-height) lg:z-40 lg:h-0 lg:items-start print:hidden">
          {accountNote}
        </div>
      )}
      <main
        id="main"
        tabIndex={-1}
        className="footer-stays flex flex-1 flex-col outline-none"
        style={{ '--footer-blocks': blocks } as CSSProperties}
      >
        {children}
      </main>
      <SiteFooter nav={nav} settings={settings} />
    </>
  )
}
