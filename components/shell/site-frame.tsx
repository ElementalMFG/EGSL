import type { ReactNode } from 'react'
import { SiteFooter } from '@/components/shell/site-footer'
import { SiteHeader } from '@/components/shell/site-header'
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
      <a
        href="#main"
        className="bg-primary text-primary-foreground sr-only z-50 rounded-sm px-4 py-3 font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to main content
      </a>
      <div aria-hidden="true" className="haze pointer-events-none absolute inset-0 -z-10" />
      <SiteHeader nav={nav} settings={settings} accountSlot={accountSlot} basketSlot={basketSlot} />
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {children}
      </main>
      <SiteFooter nav={nav} settings={settings} />
    </>
  )
}
