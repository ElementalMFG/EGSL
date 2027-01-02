import type { ReactNode } from 'react'
import Link from 'next/link'
import { MailIcon, PhoneIcon, type LucideIcon } from 'lucide-react'
import { EmailLink, PhoneLink, socialProfiles } from '@/components/blocks/contact-links'
import { Wordmark } from '@/components/blocks/wordmark'
import type { NavEntry } from '@/lib/navigation/site-nav'
import { CONFIRMED_NAME, CONFIRMED_TAGLINE } from '@/lib/settings/confirmed'
import type { PublicSettingsResult } from '@/lib/settings/public-settings'

/** Where the header's "Menu" link leads without JavaScript. */
export const FOOTER_MENU_ID = 'footer-menu'

const LINK = 'hover:text-brand inline-flex min-h-11 items-center transition-colors md:min-h-9'

// Drawn here because the icon set has no brand marks.
const MARKS: Record<string, ReactNode> = {
  Facebook: <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />,
  Instagram: (
    <>
      <rect width="20" height="20" x="2" y="2" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.5 6.5h.01" />
    </>
  ),
}

function Column({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <div id={id}>
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {children}
    </div>
  )
}

function NavList({ entries, children }: { entries: readonly NavEntry[]; children?: ReactNode }) {
  return (
    <ul className="text-muted-foreground">
      {entries.map(({ href, label }) => (
        <li key={href}>
          <Link href={href} className={LINK}>
            {label}
          </Link>
        </li>
      ))}
      {children}
    </ul>
  )
}

/** Also the way to the account without scripts, where the header has no menu. It leads by way of signing in. */
const AccountLink = () => (
  <li>
    <Link href="/customer" prefetch={false} className={LINK}>
      My account
    </Link>
  </li>
)

function ContactLine({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex min-h-11 items-center gap-2.5 md:min-h-9">
      <Icon aria-hidden="true" className="text-brand size-4 shrink-0" />
      {children}
    </li>
  )
}

/** The year is worked out again now and then, not with every visit. */
async function Year() {
  'use cache'
  return new Date().getFullYear()
}

/**
 * The public footer (FR-006) in the original's columns and bottom line: the confirmed facts, and a plain
 * link to every section and sub-page, and to the account.
 */
export function SiteFooter({
  nav,
  settings: result,
}: {
  nav: readonly NavEntry[]
  settings: PublicSettingsResult
}) {
  const settings = result.ok ? result.settings : null
  const profiles = settings ? socialProfiles(settings) : []
  const name = settings?.name ?? CONFIRMED_NAME
  const single = nav.filter((entry) => !entry.children)
  const columns = [
    ...nav.flatMap(({ href, label, children }) =>
      children ? [{ key: href, title: label, entries: children }] : [],
    ),
    { key: 'menu', title: 'Menu', entries: single },
  ]

  return (
    <footer className="bg-background">
      <div className="divider-glow" />
      <div className="mx-auto grid max-w-[87.5rem] gap-x-8 gap-y-10 px-4 py-14 md:grid-cols-2 md:px-8 lg:grid-cols-4">
        <div>
          <Wordmark alt="" sizes="288px" className="h-auto w-full max-w-72" />
          <p className="mt-4 text-xl font-bold">{name}</p>
          <p className="text-muted-foreground mt-2 text-balance">{settings?.tagline ?? CONFIRMED_TAGLINE}</p>
          {settings && (
            <ul className="text-muted-foreground mt-4">
              <ContactLine icon={PhoneIcon}>
                <PhoneLink phone={settings.phone} className={LINK} />
              </ContactLine>
              <ContactLine icon={MailIcon}>
                <EmailLink email={settings.email} className={LINK} />
              </ContactLine>
            </ul>
          )}
        </div>

        {/* Its columns are columns of the footer. The jump mark is on the first, because `contents` has no box. */}
        <nav aria-label="Footer" className="contents">
          {columns.map(({ key, title, entries }, i) => (
            <Column key={key} title={title} id={i === 0 ? FOOTER_MENU_ID : undefined}>
              <NavList entries={entries}>{key === 'menu' && <AccountLink />}</NavList>
            </Column>
          ))}
        </nav>

        {profiles.length > 0 && (
          <Column title="Follow us">
            <ul className="-ml-2.5 flex gap-1">
              {profiles.map(({ label, href }) => (
                <li key={label}>
                  <a
                    href={href}
                    className="text-muted-foreground hover:text-brand flex size-11 items-center justify-center rounded-sm transition-colors"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="size-6 fill-none stroke-current stroke-2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {MARKS[label]}
                    </svg>
                    <span className="sr-only">{label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </Column>
        )}
      </div>
      <div className="border-t">
        {/* With its last line the footer is complete: see footer-stays. */}
        <p
          id="footer-end"
          className="text-muted-foreground mx-auto max-w-[87.5rem] px-4 py-5 text-sm max-md:text-center md:px-8"
        >
          &copy; <Year /> {name}. All rights reserved.
        </p>
      </div>
    </footer>
  )
}
