import type { ReactNode } from 'react'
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
  basketSlot,
  children,
}: {
  nav?: readonly NavEntry[]
  settings: PublicSettingsResult
  /** What 006 and 011 put into the header (FR-020). */
  accountSlot?: ReactNode
  basketSlot?: ReactNode
  children: ReactNode
}) {
  return (
    <>
      <SkipLink />
      <div aria-hidden="true" className="haze pointer-events-none absolute inset-0 -z-10" />
      <SiteHeader nav={nav} settings={settings} accountSlot={accountSlot} basketSlot={basketSlot} />
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {children}
      </main>
      <SiteFooter nav={nav} settings={settings} />
    </>
  )
}
