import type { ReactNode } from 'react'
import Link from 'next/link'
import { EmailLink, PhoneLink, ProfileLink, socialProfiles } from '@/components/blocks/contact-links'
import { Wordmark } from '@/components/blocks/wordmark'
import type { NavEntry } from '@/lib/navigation/site-nav'
import { CONFIRMED_NAME, CONFIRMED_TAGLINE } from '@/lib/settings/confirmed'
import type { PublicSettingsResult } from '@/lib/settings/public-settings'

/** Where the header's "Menu" link leads without JavaScript. */
export const FOOTER_MENU_ID = 'footer-menu'

const LINK = 'hover:text-brand inline-flex min-h-11 items-center gap-1 md:min-h-9'

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-3 text-base">{title}</h2>
      {children}
    </div>
  )
}

function NavList({ entries }: { entries: readonly NavEntry[] }) {
  return (
    <ul className="text-muted-foreground flex flex-col">
      {entries.map(({ href, label }) => (
        <li key={href}>
          <Link href={href} className={LINK}>
            {label}
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** The public footer (FR-006): the confirmed facts, and a plain link to every section. */
export function SiteFooter({
  nav,
  settings: result,
}: {
  nav: readonly NavEntry[]
  settings: PublicSettingsResult
}) {
  const settings = result.ok ? result.settings : null
  const profiles = settings ? socialProfiles(settings) : []

  return (
    <footer className="border-neon-green/20 border-t">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 md:px-8 md:py-16 lg:flex lg:justify-between lg:gap-16">
        <div className="flex max-w-sm flex-col gap-4 sm:col-span-2">
          <Wordmark alt="" sizes="288px" className="h-auto w-72" />
          <p className="font-medium">{settings?.name ?? CONFIRMED_NAME}</p>
          <p className="text-muted-foreground text-balance">{settings?.tagline ?? CONFIRMED_TAGLINE}</p>
        </div>

        <nav
          id={FOOTER_MENU_ID}
          aria-label="Footer"
          className="flex flex-wrap gap-x-16 gap-y-10 sm:col-span-2"
        >
          <Column title="Menu">
            <NavList entries={nav.filter((entry) => !entry.children)} />
          </Column>
          {nav.map(
            (entry) =>
              entry.children && (
                <Column key={entry.href} title={entry.label}>
                  <NavList entries={entry.children} />
                </Column>
              ),
          )}
        </nav>

        {settings && (
          <Column title="Contact">
            <ul className="text-muted-foreground flex flex-col">
              <li className="flex min-h-11 items-center md:min-h-9">
                <PhoneLink phone={settings.phone} className={LINK} />
              </li>
              <li className="flex min-h-11 items-center md:min-h-9">
                <EmailLink email={settings.email} className={LINK} />
              </li>
            </ul>
          </Column>
        )}

        {profiles.length > 0 && (
          <Column title="Follow us">
            <ul className="text-muted-foreground flex flex-col">
              {profiles.map((profile) => (
                <li key={profile.label}>
                  <ProfileLink {...profile} className={LINK} />
                </li>
              ))}
            </ul>
          </Column>
        )}
      </div>
    </footer>
  )
}
